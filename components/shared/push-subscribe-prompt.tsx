'use client'

/**
 * Notification opt-in. `PushPromptCard` draws it; this file decides when.
 *
 * Every signed-in customer whose browser has not answered yet is asked, on
 * any page outside the excluded routes, whether or not they answered the
 * cookie banner (the card sits above it). An answer is remembered per
 * customer and expires, so nobody is silenced for good by closing a box.
 * iPhone and iPad customers in a normal tab get the Home Screen steps,
 * because their browser cannot ask from there.
 */

import * as React from 'react'
import { syncBrowserPushSubscription } from '@/lib/browser-push'
import {
  isPreviewOrVercelDeploymentHost,
  isServiceWorkerAllowedOrigin,
} from '@/lib/push-origin'
import {
  COOKIE_CONSENT_STORAGE_KEY,
  LEGACY_PUSH_PROMPT_DISMISS_KEY,
  PUSH_PROMPT_SNOOZE_MS,
  currentPushPromptMode,
  evaluatePushPromptEligibility,
  isPushPromptSnoozed,
  pushPromptSnoozeKey,
  resolvePushPromptTiming,
  type PushPromptMode,
} from '@/lib/push-prompt-helpers'
import { useNotify } from './notify'
import { PushPromptCard } from './push-prompt-card'

// Used when localStorage is blocked, so "Not now" still holds for this visit.
const snoozedInMemory = new Map<string, string>()

function readSnooze(userId: string): string | null {
  try {
    window.localStorage.removeItem(LEGACY_PUSH_PROMPT_DISMISS_KEY)
    return window.localStorage.getItem(pushPromptSnoozeKey(userId)) ?? snoozedInMemory.get(userId) ?? null
  } catch {
    return snoozedInMemory.get(userId) ?? null
  }
}

function snooze(userId: string, answer: keyof typeof PUSH_PROMPT_SNOOZE_MS) {
  const until = String(Date.now() + PUSH_PROMPT_SNOOZE_MS[answer])
  snoozedInMemory.set(userId, until)
  try {
    window.localStorage.setItem(pushPromptSnoozeKey(userId), until)
  } catch {
    /* kept in memory */
  }
}

function isCookieBannerSettled(): boolean {
  try {
    const stored = window.localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY)
    return stored === 'accepted' || stored === 'dismissed'
  } catch {
    // The banner still shows when storage is blocked; stay clear of it.
    return false
  }
}

async function getJson<T>(url: string): Promise<{ status: number; data: T | null }> {
  try {
    const res = await fetch(url, { cache: 'no-store', credentials: 'include' })
    return { status: res.status, data: res.ok ? ((await res.json()) as T) : null }
  } catch {
    return { status: 0, data: null }
  }
}

export function PushSubscribePrompt({
  enabled,
  userId,
}: {
  enabled: boolean
  /** The signed-in customer, or null for a guest. */
  userId: string | null
}) {
  const notify = useNotify()
  const [mode, setMode] = React.useState<Exclude<PushPromptMode, 'unsupported'> | null>(null)
  const [busy, setBusy] = React.useState(false)
  const [cookieSettled, setCookieSettled] = React.useState(false)

  React.useEffect(() => {
    setCookieSettled(isCookieBannerSettled())
    const onCookiesSettled = () => setCookieSettled(true)
    // Connected from somewhere else on the page (chat, permissions).
    const onConnected = () => setMode(null)
    window.addEventListener('ds:cookies-settled', onCookiesSettled)
    window.addEventListener('ds:push-connected', onConnected)
    return () => {
      window.removeEventListener('ds:cookies-settled', onCookiesSettled)
      window.removeEventListener('ds:push-connected', onConnected)
    }
  }, [])

  React.useEffect(() => {
    setMode(null)
    if (!enabled || !userId) return

    const originAllowed = isServiceWorkerAllowedOrigin(window.location.origin, {
      configuredAppUrl: process.env.NEXT_PUBLIC_APP_URL,
      allowLocalhost: true,
    })
    const isPreviewHost = isPreviewOrVercelDeploymentHost(window.location.origin)

    if (!originAllowed || isPreviewHost) {
      if (!('serviceWorker' in navigator)) return
      navigator.serviceWorker
        .getRegistrations?.()
        .then(async (regs) => {
          for (const reg of regs) {
            const existing = await reg.pushManager?.getSubscription().catch(() => null)
            await existing?.unsubscribe().catch(() => {})
          }
        })
        .catch(() => {})
      return
    }

    // An already allowed browser is connected by PushSubscribePromptGate.
    const promptMode = currentPushPromptMode()
    const decide = (server: { previewBlockedByApi: boolean; vapidPublicKey: string | null; accountPushOff: boolean }) =>
      evaluatePushPromptEligibility({
        mode: promptMode,
        isSignedIn: true,
        originAllowed,
        isPreviewHost,
        enabled,
        permission: 'Notification' in window ? Notification.permission : 'unsupported',
        snoozed: isPushPromptSnoozed(readSnooze(userId), Date.now()),
        ...server,
      }).show

    if (!decide({ previewBlockedByApi: false, vapidPublicKey: null, accountPushOff: false })) return

    let cancelled = false
    const timer = window.setTimeout(async () => {
      const [key, settings] = await Promise.all([
        getJson<{ publicKey?: string | null; previewBlocked?: boolean }>('/api/push/vapid-public-key'),
        getJson<{ settings?: { push_notifications?: boolean } }>('/api/wallet/settings'),
      ])
      if (cancelled || key.status === 401 || settings.status === 401) return
      const show = decide({
        previewBlockedByApi: Boolean(key.data?.previewBlocked),
        vapidPublicKey: key.data?.publicKey ?? null,
        accountPushOff: settings.data?.settings?.push_notifications === false,
      })
      if (show && promptMode !== 'unsupported') setMode(promptMode)
    }, resolvePushPromptTiming(isCookieBannerSettled()).delayMs)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [enabled, userId])

  if (!mode || !userId) return null

  const close = (answer: keyof typeof PUSH_PROMPT_SNOOZE_MS) => {
    snooze(userId, answer)
    setMode(null)
  }

  async function handleEnable() {
    if (busy || !userId) return
    setBusy(true)
    try {
      const permission = await Notification.requestPermission()
      if (permission === 'default') {
        close('closed')
        return
      }
      setMode(null)
      if (permission === 'denied') {
        notify.info('Notifications are blocked', 'To allow them later, open Settings, then Notifications.')
        return
      }
      if (await syncBrowserPushSubscription()) {
        notify.success('Notifications are on', 'You will get booking updates and replies on this device.')
      } else {
        notify.error('This device was not saved', 'Open Settings, then Notifications, to try again.')
      }
    } catch {
      close('closed')
    } finally {
      setBusy(false)
    }
  }

  const { mobileBottomClass, desktopBottomClass } = resolvePushPromptTiming(cookieSettled)

  return (
    <div
      role="dialog"
      aria-label="Turn on notifications"
      className={`fixed ${mobileBottomClass} ${desktopBottomClass} left-3 right-[84px] md:left-5 md:right-auto md:w-[332px] z-[85] transition-[bottom] duration-200`}
    >
      <PushPromptCard
        mode={mode}
        now={new Date()}
        busy={busy}
        onEnable={handleEnable}
        onDismiss={() => close(mode === 'ios-install' ? 'install' : 'later')}
      />
    </div>
  )
}
