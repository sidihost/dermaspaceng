import test from 'node:test'
import assert from 'node:assert/strict'
import * as jsxRuntime from 'react/jsx-runtime'
import { load } from './helpers/route-module'
import { pushSendError } from '../lib/push-diagnostics'
import * as origin from '../lib/push-origin'
import * as prompt from '../lib/push-prompt-helpers'

const tick = () => new Promise((resolve) => setTimeout(resolve, 0))
const NextResponse = { json: (data: any, opts: any = {}) => ({ data, status: opts.status || 200 }) }

/** Just enough of React to run one component: state, refs and mount effects. */
function hooks() {
  const states: any[] = []
  let cursor = 0
  const deps: any[] = []
  const next = (initial: any) => {
    const i = cursor++
    if (!(i in states)) states[i] = typeof initial === 'function' ? initial() : initial
    return i
  }
  const react = {
    useState(initial: any) {
      const i = next(initial)
      return [states[i], (v: any) => { states[i] = typeof v === 'function' ? v(states[i]) : v }]
    },
    useRef: (initial: any) => states[next(() => ({ current: initial }))],
    useCallback: (fn: any) => fn,
    useId: () => 'id',
    useEffect(run: any, on: any[]) {
      const i = next(undefined)
      const key = JSON.stringify(on)
      if (deps[i] === key) return
      states[i]?.()
      deps[i] = key
      states[i] = run()
    },
  }
  return { react, render: (fn: () => any) => { cursor = 0; return fn() } }
}

function find(node: any, match: (n: any) => boolean): any {
  if (!node || typeof node !== 'object') return
  if (match(node)) return node
  for (const child of [node.props?.children].flat(Infinity)) {
    const found = find(child, match)
    if (found) return found
  }
}

// ---------------------------------------------------------------- the pop-up

function promptHarness(opts: { permission?: string; accountPushOff?: boolean; storage?: Record<string, string>; now?: number } = {}) {
  const storage: Record<string, string> = opts.storage ?? {}
  const clock = { now: opts.now ?? 1_800_000_000_000 }
  const toasts: string[] = []
  const Notification: any = {
    permission: 'default',
    requestPermission: async () => (Notification.permission = opts.permission ?? 'granted'),
  }
  let saves = 0
  const { react, render } = hooks()
  const api = load('components/shared/push-subscribe-prompt.tsx', {
    react, 'react/jsx-runtime': jsxRuntime,
    '@/lib/browser-push': { syncBrowserPushSubscription: async () => { saves++; return true } },
    '@/lib/push-origin': origin,
    '@/lib/push-prompt-helpers': { ...prompt, currentPushPromptMode: () => 'browser' },
    './notify': { useNotify: () => ({ success: (t: string) => toasts.push(t), error: (t: string) => toasts.push(t), info: (t: string) => toasts.push(t) }) },
    './push-prompt-card': { PushPromptCard: 'card' },
  }, {
    process: { env: {} }, Notification, navigator: {}, Date: class extends Date { static now() { return clock.now } },
    window: {
      Notification, location: { origin: 'https://dermaspaceng.com' },
      addEventListener() {}, removeEventListener() {}, clearTimeout() {},
      setTimeout: (fn: any) => { void fn() },
      localStorage: {
        getItem: (k: string) => storage[k] ?? null,
        setItem: (k: string, v: string) => { storage[k] = v },
        removeItem: (k: string) => { delete storage[k] },
      },
    },
    fetch: async (url: string) => ({
      ok: true, status: 200,
      json: async () => url.endsWith('vapid-public-key')
        ? { publicKey: 'key' } : { settings: { push_notifications: !opts.accountPushOff } },
    }),
  })
  const card = async (userId: string | null = 'ada') => {
    render(() => api.PushSubscribePrompt({ enabled: true, userId }))
    await tick()
    return find(render(() => api.PushSubscribePrompt({ enabled: true, userId })), (n) => n.type === 'card')
  }
  return { card, storage, toasts, clock, saves: () => saves }
}

test('a customer who never answered the cookie banner is asked, even with the old never-ask-again flag', async () => {
  const { card, storage } = promptHarness({ storage: { [prompt.LEGACY_PUSH_PROMPT_DISMISS_KEY]: '1' } })
  assert.ok(await card())
  assert.equal(prompt.LEGACY_PUSH_PROMPT_DISMISS_KEY in storage, false)
})

test('guests and customers who switched push off are not asked', async () => {
  assert.equal(await promptHarness().card(null), undefined)
  assert.equal(await promptHarness({ accountPushOff: true }).card(), undefined)
})

test('closing the browser box asks that customer again tomorrow, and the next customer now', async () => {
  const first = promptHarness({ permission: 'default' })
  ;(await first.card())!.props.onEnable()
  await tick()
  assert.equal(await first.card(), undefined)
  assert.equal(first.saves(), 0)

  const storage = first.storage
  assert.equal(await promptHarness({ storage }).card('ada'), undefined)
  assert.ok(await promptHarness({ storage }).card('tomi'))
  assert.ok(await promptHarness({ storage, now: first.clock.now + prompt.PUSH_PROMPT_SNOOZE_MS.closed }).card('ada'))
})

test('allowing saves the device; blocking says where to undo it', async () => {
  const allow = promptHarness()
  ;(await allow.card())!.props.onEnable()
  await tick()
  assert.equal(allow.saves(), 1)
  assert.deepEqual(allow.toasts, ['Notifications are on'])

  const block = promptHarness({ permission: 'denied' })
  ;(await block.card())!.props.onEnable()
  await tick()
  assert.equal(block.saves(), 0)
  assert.deepEqual(block.toasts, ['Notifications are blocked'])
})

// ------------------------------------------------------- the device in Settings

test('device card shows the save failure, then the exact safe test error, then acceptance (not guaranteed display)', async () => {
  let failingSave = true
  let failingSend = true
  let sends = 0
  let connected = 0
  const { react, render } = hooks()
  const api = load('components/shared/browser-push-settings.tsx', {
    react, 'react/jsx-runtime': jsxRuntime,
    'lucide-react': { BellOff: 'off', BellRing: 'on', Smartphone: 'phone', CircleHelp: 'help', RefreshCw: 'retry', Send: 'send' },
    './home-screen-steps': { HomeScreenSteps: 'steps' },
    '@/lib/push-prompt-helpers': { currentPushPromptMode: () => 'browser' },
    '@/lib/browser-push': { connectBrowserPush: async () => {
      if (failingSave) throw new Error('Could not save this device (HTTP 500).')
      return { endpoint: 'https://fcm.googleapis.com/fcm/send/fake' }
    } },
  }, {
    Notification: { permission: 'granted' }, Error,
    window: { addEventListener() {}, removeEventListener() {} },
    fetch: async () => {
      sends++
      const body = failingSend ? { ok: false, error: pushSendError(403) } : { ok: true }
      return { ok: !failingSend, status: failingSend ? 422 : 200, json: async () => body }
    },
  })
  const view = (alertsOn = true) => render(() => api.BrowserPushSettings({ alertsOn, onConnected: () => { connected++ } }))
  const click = async (label: string) => {
    const button = find(view(), (n) => n.type === 'button' && [n.props.children].flat(Infinity).includes(label))
    assert.ok(button, `no "${label}" button`)
    const icon = find(button, (n) => ['retry', 'send'].includes(n.type))
    assert.ok(icon, `no action icon on "${label}"`)
    assert.equal(icon.props['aria-hidden'], 'true')
    assert.match(icon.props.className, /size-4 shrink-0/)
    button.props.onClick()
    await tick()
  }
  const message = () => find(view(), (n) => n.props?.role === 'status').props.children

  view()
  await tick()
  assert.match(message(), /Could not save.*HTTP 500/)
  await click('Try again')
  assert.match(message(), /Could not save.*HTTP 500/)
  assert.equal(connected, 0)
  assert.equal(sends, 0)
  failingSave = false
  await click('Try again')
  assert.equal(connected, 1)
  await click('Send a test')
  assert.match(message(), /HTTP 403/)
  failingSend = false
  await click('Send a test')
  assert.match(message(), /accepted by the push service/)
  assert.match(message(), /Focus/)
  assert.equal(sends, 2)
  // Connected, but the account switch is off: no test that could never arrive.
  assert.equal(find(view(false), (n) => n.type === 'button'), undefined)
})

test('a switch that cannot be saved goes back and says so', async () => {
  const { react, render } = hooks()
  const { useAutoSave } = load('components/shared/preference-list.tsx', { react, 'react/jsx-runtime': jsxRuntime }, { Set })
  let values: any = { push: true }
  let ok = false
  const seen: any[] = []
  const hook = () => render(() => useAutoSave((update: any) => { values = update(values); seen.push(values.push) }, async () => { if (!ok) throw new Error() }))
  await hook().change('push', false)
  assert.deepEqual(seen, [false, true])
  assert.equal(hook().states.push, 'failed')
  ok = true
  await hook().change('push', false)
  assert.equal(values.push, false)
  assert.equal(hook().states.push, 'saved')
})

// ---------------------------------------------------------------- saved choices

function walletSettingsRoute(opts: { prefsFail?: boolean; optedIn?: boolean } = {}) {
  const calls: any[] = []
  const sql: any = async (parts: string[], ...values: any[]) => {
    if (opts.prefsFail) throw new Error('down')
    calls.push([parts.join('?'), values])
    return []
  }
  const route = load('app/api/wallet/settings/route.ts', {
    'next/server': { NextResponse },
    '@/lib/auth': { getCurrentUser: async () => ({ id: 'ada' }) },
    '@/lib/db': { sql },
    '@/lib/push-preferences': { isPushOptedIn: async () => opts.optedIn ?? true },
    '@/lib/wallet': {
      getOrCreateWalletSettings: async () => { calls.push(['create']); return { push_notifications: true } },
      updateWalletSettings: async (_: string, updates: any) => { calls.push(['update', updates]); return { push_notifications: true, email_notifications: true, ...updates } },
    },
  }, { Set })
  const put = (body: any) => route.PUT({ json: async () => body })
  return { route, put, calls }
}

test('one switch saves alone, for a customer with no settings row yet, without touching the others', async () => {
  const { put, calls } = walletSettingsRoute()
  const res = await put({ email_notifications: false, is_admin: true })
  assert.equal(res.status, 200)
  assert.deepEqual(calls.map((c) => c[0]).slice(0, 2), ['create', 'update'])
  assert.equal(JSON.stringify(calls[1][1]), '{"email_notifications":false}')
  const [, values] = calls.find((c) => /INSERT INTO notification_preferences/.test(c[0]))
  assert.deepEqual(Array.from(values), ['ada', true, false, false, true])
})

test('the push switch shows off when either table is off, and a half-saved change is an error', async () => {
  const { route } = walletSettingsRoute({ optedIn: false })
  assert.equal((await route.GET()).data.settings.push_notifications, false)
  const broken = walletSettingsRoute({ prefsFail: true })
  assert.equal((await broken.put({ push_notifications: true })).status, 500)
  assert.equal((await broken.put({ email_notifications: true })).status, 200)
})

test('changing an admin switch keeps the other switches and the saved email identity', async () => {
  const writes: any[] = []
  const route = load('app/api/admin/preferences/route.ts', {
    '@/lib/admin-alert-preferences': load('lib/admin-alert-preferences.ts', { './db': { sql: async () => [] } }),
    'next/server': { NextResponse },
    '@/lib/auth': { requireAdmin: async () => ({ id: 'admin' }) },
    '@/lib/db': { sql: async (parts: string[], ...values: any[]) => {
      writes.push([parts.join('?'), values])
      return [{ value: { newUserAlerts: false, giftCardAlerts: false } }]
    } },
  })
  const res = await route.POST({ json: async () => ({ notifications: { newUserAlerts: false, junk: 'x' } }) })
  assert.equal(writes.length, 1)
  assert.match(writes[0][0], /value\s+= app_settings\.value \|\| \?/)
  assert.equal(writes[0][1][2], '{"newUserAlerts":false}')
  assert.equal(res.data.preferences.notifications.giftCardAlerts, false)
  assert.equal(res.data.preferences.email, undefined)
})

test('the budget alerts switch decides whether the budget email is sent', async () => {
  for (const [budget_alerts, expected] of [[true, true], [false, false], [undefined, true]] as const) {
    const { checkWalletPaymentBudget } = load('lib/wallet-payment-effects.ts', {
      '@/lib/wallet': {
        getOrCreateWalletSettings: async () => ({ monthly_budget: 100, budget_alert_threshold: 80, email_notifications: true, budget_alerts }),
        getUserMonthlySpending: async () => 80,
      },
      '@/lib/wallet-emails': {},
    })
    assert.equal(Boolean((await checkWalletPaymentBudget('ada', 5)).alert), expected)
  }
})

test('the wallet top-ups switch silences the push, never the bell entry, and a failed read keeps it on', async () => {
  for (const [read, expected] of [
    [async () => ({ transaction_alerts: true }), true],
    [async () => ({ transaction_alerts: false }), false],
    [async () => { throw new Error('down') }, true],
  ] as const) {
    const sent: any[] = []
    const { finalizeWalletFunding } = load('lib/wallet-funding.ts', {
      './wallet': {
        creditWallet: async () => ({ success: true }), getWalletBalance: async () => 5000, getOrCreateWalletSettings: read,
      },
      './db': { query: async () => ({ rows: [] }) },
      './auth': { getUserById: async () => null },
      './wallet-emails': {},
      './notifications': { notifyUser: async (n: any) => { sent.push(n) } },
    })
    await finalizeWalletFunding({ userId: 'ada', amount: 5000, paymentReference: 'WF_1' })
    assert.equal(sent.length, 1)
    assert.equal(sent[0].push, expected)
  }
})


test('notification opt-in and blocked help keep their labels with decorative action icons', async () => {
  for (const permission of ['default', 'denied']) {
    const { react, render } = hooks()
    let helpOpened = 0
    const { BrowserPushSettings } = load('components/shared/browser-push-settings.tsx', {
      react, 'react/jsx-runtime': jsxRuntime,
      'lucide-react': { BellOff: 'off', BellRing: 'on', Smartphone: 'phone', CircleHelp: 'help', RefreshCw: 'retry', Send: 'send' },
      './home-screen-steps': { HomeScreenSteps: 'steps' },
      '@/lib/push-prompt-helpers': { currentPushPromptMode: () => 'browser' },
      '@/lib/browser-push': { connectBrowserPush: async () => ({}) },
    }, {
      Notification: { permission },
      window: { addEventListener() {}, removeEventListener() {} },
    })
    const view = () => render(() => BrowserPushSettings({ onBlockedHelp: () => { helpOpened++ } }))
    view()
    await tick()
    const button = find(view(), (n) => n.type === 'button')
    assert.ok(button)
    const label = permission === 'default' ? 'Turn on alerts' : 'Show me how'
    assert.ok([button.props.children].flat(Infinity).includes(label))
    assert.match(button.props.className, /min-h-11/)
    assert.match(button.props.className, /gap-2/)
    const icon = find(button, (n) => n.type === (permission === 'default' ? 'on' : 'help'))
    assert.equal(icon.props['aria-hidden'], 'true')
    if (permission === 'denied') {
      button.props.onClick()
      assert.equal(helpOpened, 1)
    }
  }
})

test('the notification pop-up shows the same decorative bell, including while turning on', () => {
  const { PushPromptCard } = load('components/shared/push-prompt-card.tsx', {
    'react/jsx-runtime': jsxRuntime,
    'lucide-react': { BellRing: 'bell' },
    '@/components/previews/preview-parts': { LogoButterfly: 'butterfly' },
    './home-screen-steps': { HomeScreenSteps: 'steps' },
  })
  for (const busy of [false, true]) {
    let enabled = 0
    const view = PushPromptCard({ now: new Date('2026-12-30T10:00:00Z'), busy, onEnable: () => { enabled++ }, onDismiss() {} })
    const button = find(view, (n) => n.type === 'button')
    assert.equal(button.props.disabled, busy)
    assert.ok(button.props.children.includes(busy ? 'Turning on…' : 'Turn on notifications'))
    const icon = find(button, (n) => n.type === 'bell')
    assert.equal(icon.props['aria-hidden'], 'true')
    assert.match(icon.props.className, /size-4 shrink-0/)
    if (!busy) {
      button.props.onClick()
      assert.equal(enabled, 1)
    }
  }
  const install = PushPromptCard({ mode: 'ios-install', now: new Date(), busy: false, onEnable() {}, onDismiss() {} })
  assert.equal(find(install, (n) => n.type === 'bell'), undefined)
})


test('the notifications permission-row Allow button also has the bell and still requests permission', async () => {
  const { react, render } = hooks()
  let granted = 0
  const Notification = { permission: 'default', requestPermission: async () => { Notification.permission = 'granted'; return 'granted' } }
  const { PermissionsPanel } = load('components/shared/permissions-panel.tsx', {
    react: { ...react, useMemo: (fn: any) => fn() },
    'react/jsx-runtime': jsxRuntime,
    'lucide-react': { Bell: 'bell', BellRing: 'ring', Camera: 'camera', Mic: 'mic', MapPin: 'pin', Calendar: 'calendar', Check: 'check', ExternalLink: 'external', Copy: 'copy', RefreshCw: 'refresh', ChevronUp: 'up' },
    '@/lib/browser-push': { syncBrowserPushSubscription: async () => true },
    './browser-push-settings': { BrowserPushSettings: 'settings' },
  }, {
    Notification, navigator: {},
    window: { addEventListener() {}, removeEventListener() {} },
    document: { addEventListener() {}, removeEventListener() {} },
  })
  const view = () => render(() => PermissionsPanel({ onClose() {}, onNotificationGranted: () => { granted++ } }))
  view()
  await tick()
  const row = find(view(), (n) => n.props?.id === 'permission-notifications')
  const button = find(row, (n) => n.type === 'button')
  assert.ok(button.props.children.includes('Allow'))
  const icon = find(button, (n) => n.type === 'ring')
  assert.equal(icon.props['aria-hidden'], 'true')
  assert.match(icon.props.className, /shrink-0/)
  button.props.onClick()
  await tick()
  assert.equal(granted, 1)
  const allowed = find(view(), (n) => n.props?.id === 'permission-notifications')
  assert.equal(find(allowed, (n) => n.type === 'button'), undefined)
})
