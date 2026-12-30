import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/route-module'
import * as origin from '../lib/push-origin'
import { pushSendError } from '../lib/push-diagnostics'
import { urlBase64ToUint8Array } from '../lib/push-prompt-helpers'
import * as jsxRuntime from 'react/jsx-runtime'

const endpoint = 'https://fcm.googleapis.com/fcm/send/fake-test-device'
const jsonResponse = (data: any, opts: any = {}) => ({ ...opts, data, status: opts.status || 200, ok: !opts.status || opts.status < 400 })
const response = (data: any, status = 200) => ({ ok: status < 400, status, json: async () => data })
const subscription = (key = new Uint8Array([1, 2, 3]), unsubscribe = async () => true) => ({
  endpoint, options: { applicationServerKey: key.buffer }, unsubscribe,
  toJSON: () => ({ endpoint, keys: { auth: 'fake', p256dh: 'fake' } }),
})

function browserHarness({ existing = subscription(), saveStatus = 200, configured = true, previewBlocked = false, permission = 'granted' } = {}) {
  const calls: any[] = []
  const sub = subscription()
  const manager = {
    getSubscription: async () => existing,
    subscribe: async (options: any) => { calls.push(['subscribe', options]); return sub },
  }
  const api = load('lib/browser-push.ts', { './push-prompt-helpers': { urlBase64ToUint8Array } }, {
    Uint8Array, setTimeout, clearTimeout, Event,
    window: { PushManager: {}, dispatchEvent: () => {} },
    navigator: { serviceWorker: { ready: Promise.resolve({ pushManager: manager }) } },
    Notification: { permission },
    fetch: async (url: string, options: any) => {
      calls.push([url, options])
      if (url.endsWith('vapid-public-key')) return response({ configured, publicKey: 'AQID', previewBlocked })
      return response({}, url.endsWith('/subscribe') ? saveStatus : 200)
    },
  })
  return { api, calls, manager }
}

test('current-key subscriptions are reused and saved for the signed-in customer', async () => {
  const { api, calls } = browserHarness()
  assert.equal(await api.syncBrowserPushSubscription(), true)
  assert.equal(calls.filter(c => c[0] === 'subscribe').length, 0)
  const saved = calls.find(c => c[0] === '/api/push/subscribe')
  assert.equal(saved[1].credentials, 'include')
  assert.equal(JSON.parse(saved[1].body).subscription.endpoint, endpoint)
})

test('old-key devices unsubscribe, remove their old row and reconnect with the current key', async () => {
  let removed = 0
  const { api, calls } = browserHarness({ existing: subscription(new Uint8Array([4]), async () => { removed++; return true }) })
  await api.connectBrowserPush()
  assert.equal(removed, 1)
  assert.deepEqual(Array.from(calls.find(c => c[0] === 'subscribe')[1].applicationServerKey), [1, 2, 3])
  assert.equal(calls.filter(c => c[0] === '/api/push/unsubscribe').length, 1)
})

test('failed renewal never subscribes over an old active key', async () => {
  const { api, calls } = browserHarness({ existing: subscription(new Uint8Array([4]), async () => false) })
  await assert.rejects(api.connectBrowserPush(), /Could not disconnect/)
  assert.equal(calls.some(c => c[0] === 'subscribe'), false)
})

test('legacy subscriptions without a recorded application key are renewed', async () => {
  const existing = { ...subscription(), options: {} }
  const { api, calls } = browserHarness({ existing: existing as any })
  await api.connectBrowserPush()
  assert.equal(calls.filter(c => c[0] === 'subscribe').length, 1)
})

for (const status of [401, 403, 500]) {
  test(`device save HTTP ${status} is not reported as enabled`, async () => {
    const { api } = browserHarness({ saveStatus: status })
    assert.equal(await api.syncBrowserPushSubscription(), false)
    await assert.rejects(api.connectBrowserPush(), status === 401 ? /Sign in/ : new RegExp(`HTTP ${status}`))
  })
}

test('preview, missing server keys and denied permission never save a device', async () => {
  for (const options of [{ previewBlocked: true }, { configured: false }, { permission: 'denied' }]) {
    const { api, calls } = browserHarness(options)
    assert.equal(await api.syncBrowserPushSubscription(), false)
    assert.equal(calls.some(c => c[0] === '/api/push/subscribe'), false)
  }
})

test('concurrent sync callers share one save and subscription operation', async () => {
  const { api, calls } = browserHarness()
  const results = await Promise.all([api.connectBrowserPush(), api.connectBrowserPush()])
  assert.equal(results[0], results[1])
  assert.equal(calls.filter(c => c[0] === '/api/push/subscribe').length, 1)
})

test('push preferences respect the site flag and both existing opt-outs', async () => {
  for (const [flag, pref, wallet, expected] of [
    [false, true, true, false], [true, false, true, false],
    [true, true, false, false], [true, true, true, true],
  ]) {
    const api = load('lib/push-preferences.ts', {
      './db': { sql: async (strings: any) => strings.join('').includes('notification_preferences') ? [{ push_enabled: pref }] : [{ push_notifications: wallet }] },
      './feature-flags': { isFeatureEnabled: async () => flag },
    })
    assert.equal(await api.isUserPushAllowed('fake-customer'), expected)
  }
})

test('legacy missing preference tables allow push; a null push_enabled preserves the existing opt-out', async () => {
  for (const missing of [false, true]) {
    const api = load('lib/push-preferences.ts', {
      './db': { sql: async () => { if (missing) throw new Error('missing optional table'); return [{ push_enabled: null }] } },
      './feature-flags': { isFeatureEnabled: async () => true },
    })
    assert.equal(await api.isUserPushAllowed('fake-customer'), missing)
  }
})

function testRoute({ user = { id: 'fake-customer' }, allowed = true, sendResult = { ok: true } as any } = {}) {
  const sends: any[] = []
  const api = load('app/api/push/test/route.ts', {
    'next/server': { NextResponse: { json: jsonResponse } },
    '@/lib/auth': { getCurrentUser: async () => user },
    '@/lib/push': { sendTestPush: async (...args: any[]) => { sends.push(args); return sendResult } },
    '@/lib/push-preferences': { isUserPushAllowed: async () => allowed },
    '@/lib/push-origin': origin,
  }, { process: { env: {} } })
  const request = (host = 'https://dermaspaceng.com', body: any = { endpoint }) => ({
    headers: new Headers({ origin: host }),
    nextUrl: new URL('https://dermaspaceng.com/api/push/test'),
    json: async () => body,
  })
  return { api, sends, request }
}

test('self-test authenticates, rejects cross-site requests and respects opt-outs', async () => {
  const anonymous = testRoute({ user: null })
  assert.equal((await anonymous.api.POST(anonymous.request())).status, 401)
  const disabled = testRoute({ allowed: false })
  assert.equal((await disabled.api.POST(disabled.request())).status, 409)
  assert.equal(disabled.sends.length, 0)
  const own = testRoute()
  assert.equal((await own.api.POST(own.request('https://evil.example'))).status, 403)
  assert.equal((await own.api.POST(own.request(undefined, { endpoint: 'http://127.0.0.1' }))).status, 400)
  const result = await own.api.POST(own.request())
  assert.equal(result.status, 200)
  assert.deepEqual(own.sends[0], ['fake-customer', endpoint])
  assert.equal(result.headers['Cache-Control'], 'no-store')
})

test('self-test returns actionable send failure instead of a false success', async () => {
  const { api, request } = testRoute({ sendResult: { ok: false, error: pushSendError(403) } })
  const result = await api.POST(request())
  assert.equal(result.status, 422)
  assert.match(result.data.error, /HTTP 403/)
})

function pushHarness({ env = { VAPID_PUBLIC_KEY: 'fake-public', VAPID_PRIVATE_KEY: 'fake-private' } as Record<string, string>, rows = [{ id: 'fake-row', user_id: 'fake-customer', endpoint, origin: 'https://dermaspaceng.com', p256dh: 'fake', auth: 'fake' }], status = 0, badConfig = false } = {}) {
  const queries: any[] = []
  const sends: any[] = []
  const api = load('lib/push.ts', {
    './db': { sql: async (strings: any, ...values: any[]) => {
      const text = strings.join('')
      queries.push([text, values])
      return text.includes('SELECT id, endpoint') ? rows : []
    } },
    './push-origin': { ...origin, isPreviewDeploymentEnv: () => origin.isPreviewDeploymentEnv(env) },
    './push-diagnostics': { pushSendError },
    'web-push': {
      setVapidDetails: () => { if (badConfig) throw new Error('private-secret-value') },
      sendNotification: async (...args: any[]) => { sends.push(args); if (status) throw { statusCode: status, body: 'private-secret-value' } },
    },
  }, { process: { env } })
  return { api, queries, sends }
}

test('test push queries only the signed-in owner and requested endpoint', async () => {
  const { api, queries, sends } = pushHarness()
  assert.equal((await api.sendTestPush('fake-customer', endpoint)).ok, true)
  const select = queries.find(q => q[0].includes('SELECT id, endpoint'))
  assert.match(select[0], /WHERE user_id = .* AND endpoint = /)
  assert.deepEqual(select[1], ['fake-customer', endpoint])
  assert.equal(sends.length, 1)
  assert.equal(JSON.parse(sends[0][1]).url, 'https://dermaspaceng.com/dashboard/notifications')
})

test('test push reports absent device, invalid configuration and preview without sending', async () => {
  for (const [options, match] of [
    [{ env: {} }, /keys are not configured/],
    [{ env: { VERCEL_ENV: 'preview' } }, /preview/],
    [{ rows: [] }, /not saved/],
    [{ badConfig: true }, /configuration is invalid/],
  ] as const) {
    const { api, sends } = pushHarness(options as any)
    const result = await api.sendTestPush('fake-customer', endpoint)
    assert.equal(result.ok, false)
    assert.match(result.error, match)
    assert.doesNotMatch(result.error, /private-secret-value/)
    assert.equal(sends.length, 0)
  }
})

test('expired subscriptions are removed; auth failures stay saved and report a safe HTTP error', async () => {
  for (const status of [401, 403, 404, 410, 429, 500]) {
    const { api, queries } = pushHarness({ status })
    const result = await api.sendTestPush('fake-customer', endpoint)
    assert.equal(result.ok, false)
    assert.match(result.error, status === 404 || status === 410 ? /expired/ : new RegExp(`HTTP ${status}`))
    assert.doesNotMatch(result.error, /private-secret-value|fcm\.googleapis/)
    assert.equal(queries.some(q => q[0].includes('DELETE FROM')), status === 404 || status === 410)
  }
})

test('customer notifications and live-chat replies honor preferences and keep deep links', async () => {
  for (const allowed of [true, false]) {
    const sends: any[] = []
    let id = 0
    const api = load('lib/notifications.ts', {
      crypto: { randomUUID: () => `fake-notification-${++id}` },
      './db': { sql: async () => [], query: async () => ({ rows: [] }) },
      './push': { sendPushToUser: async (...args: any[]) => sends.push(args) },
      './push-origin': origin,
      './push-preferences': { isUserPushAllowed: async () => allowed },
      './notifications-column': { ensureNotificationsSchema: async () => {}, resolveReadColumn: async () => 'read' },
    })
    await api.notifyUser({ userId: 'fake-customer', title: 'Booking update', message: 'Confirmed', type: 'status_update', actionUrl: '/dashboard/bookings' })
    await api.notifyUser({ userId: 'fake-customer', title: 'Another booking update', message: 'Changed', type: 'status_update', actionUrl: '/dashboard/bookings' })
    await api.sendLiveChatReplyPush({ userId: 'fake-customer', senderName: 'Staff', body: 'Hello', sessionId: 'fake-chat', actionUrl: '/?openLiveChat=1' })
    assert.equal(sends.length, allowed ? 3 : 0)
    if (allowed) {
      assert.equal(sends[0][1].url, 'https://dermaspaceng.com/dashboard/bookings')
      assert.notEqual(sends[0][1].tag, sends[1][1].tag)
      assert.equal(sends[2][1].url, '/?openLiveChat=1')
    }
  }
})

test('device registration does not claim success without configured storage', async () => {
  let writes = 0
  const api = load('app/api/push/subscribe/route.ts', {
    'next/server': { NextResponse: { json: jsonResponse } },
    '@/lib/auth': { getCurrentUser: async () => ({ id: 'fake-customer' }) },
    '@/lib/db': { isDatabaseConfigured: () => false, sql: async () => { writes++; return [] } },
    '@/lib/push': { ensurePushSchema: async () => {} },
    '@/lib/push-origin': origin,
  }, { process: { env: {} } })
  const result = await api.POST({
    headers: new Headers({ origin: 'https://dermaspaceng.com', host: 'dermaspaceng.com' }),
    json: async () => ({ subscription: subscription().toJSON() }),
  })
  assert.equal(result.status, 503)
  assert.equal(writes, 0)
})

test('settings show save failure, then the exact safe test error, then acceptance (not guaranteed display)', async () => {
  const states: any[] = []
  let cursor = 0
  let failingSave = true
  let failingSend = true
  let sends = 0
  const api = load('components/shared/browser-push-settings.tsx', {
    react: {
      useEffect() {},
      useState(initial: any) {
        const i = cursor++
        if (!(i in states)) states[i] = initial
        return [states[i], (value: any) => { states[i] = value }]
      },
    },
    'react/jsx-runtime': jsxRuntime,
    '@/lib/browser-push': { connectBrowserPush: async () => {
      if (failingSave) throw new Error('Could not save this device (HTTP 500).')
      return subscription()
    } },
  }, {
    Notification: { permission: 'granted' },
    fetch: async () => { sends++; return response(failingSend ? { ok: false, error: pushSendError(403) } : { ok: true }, failingSend ? 422 : 200) },
    Error,
  })
  const render = () => { cursor = 0; return api.BrowserPushSettings() }
  const visit = (node: any, predicate: (n: any) => boolean): any => {
    if (!node || typeof node !== 'object') return
    if (predicate(node)) return node
    for (const child of [node.props?.children].flat()) {
      const found = visit(child, predicate)
      if (found) return found
    }
  }
  const click = async (label: string) => {
    visit(render(), n => n.type === 'button' && n.props.children === label).props.onClick()
    // Click handlers deliberately launch async work with `void`.
    await new Promise(resolve => setTimeout(resolve, 0))
  }
  const message = () => visit(render(), n => n.props?.role === 'status').props.children
  await click('Reconnect this device')
  assert.match(message(), /Could not save.*HTTP 500/)
  assert.doesNotMatch(message(), /Device connected/)
  assert.equal(sends, 0)
  failingSave = false
  await click('Send test')
  assert.match(message(), /HTTP 403/)
  failingSend = false
  await click('Send test')
  assert.match(message(), /accepted by the push service/)
  assert.match(message(), /Focus settings/)
  assert.equal(sends, 2)
})
