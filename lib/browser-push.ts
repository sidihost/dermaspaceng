import { urlBase64ToUint8Array } from './push-prompt-helpers'

/** Renew subscriptions made with a previous application key (including unknown legacy keys). */
export async function subscribeWithCurrentKey(manager: PushManager, publicKey: string) {
  const key = urlBase64ToUint8Array(publicKey)
  let existing = await manager.getSubscription()
  const oldKey = existing?.options?.applicationServerKey
  const bytes = oldKey ? new Uint8Array(oldKey) : null
  if (existing && (!bytes || bytes.length !== key.length || bytes.some((b, i) => b !== key[i]))) {
    const endpoint = existing.endpoint
    if (!(await existing.unsubscribe())) throw new Error('Could not disconnect the old browser subscription. Try again.')
    // Best effort: expired old rows are also removed on the next send.
    await fetch('/api/push/unsubscribe', {
      method: 'POST', credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ endpoint }),
    }).catch(() => undefined)
    existing = null
  }
  return existing || manager.subscribe({ userVisibleOnly: true, applicationServerKey: key as BufferSource })
}

let connecting: Promise<PushSubscription> | null = null

async function connect(): Promise<PushSubscription> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('Browser push is not supported here. On iPhone or iPad, add Dermaspace to your Home Screen and open it there.')
  }
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    throw new Error('Allow notifications in your browser settings first.')
  }
  const response = await fetch('/api/push/vapid-public-key', { cache: 'no-store', credentials: 'include' })
  if (!response.ok) throw new Error(response.status === 401 ? 'Sign in to connect this device.' : `Could not load push settings (HTTP ${response.status}).`)
  const { configured, publicKey, previewBlocked } = await response.json()
  if (previewBlocked) throw new Error('Push is disabled on preview deployments. Open dermaspaceng.com.')
  if (!configured || !publicKey) throw new Error('Server push keys are not configured. Ask an administrator to check VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY.')
  // Do not wait forever for a worker that was never registered.
  let timer: ReturnType<typeof setTimeout>
  const registration = await Promise.race([
    navigator.serviceWorker.ready,
    new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Service worker is not ready. Reload the site and try again.')), 10000) }),
  ]).finally(() => clearTimeout(timer))
  const subscription = await subscribeWithCurrentKey(registration.pushManager, publicKey)
  const saved = await fetch('/api/push/subscribe', {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subscription: subscription.toJSON() }),
  })
  if (!saved.ok) {
    throw new Error(saved.status === 401 ? 'Sign in to save this device.' : `Could not save this device (HTTP ${saved.status}). Reconnect and try again.`)
  }
  window.dispatchEvent(new Event('ds:push-connected'))
  return subscription
}

export function connectBrowserPush(): Promise<PushSubscription> {
  if (!connecting) connecting = connect().finally(() => { connecting = null })
  return connecting
}

export async function syncBrowserPushSubscription(): Promise<boolean> {
  try { await connectBrowserPush(); return true } catch { return false }
}
