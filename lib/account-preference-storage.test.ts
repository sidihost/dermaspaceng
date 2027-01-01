import { test, beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  activateAccountPreferences, deactivateAccountPreferences, installConsent,
  mergePreferenceEntries, newestConsent, persistAccountConsent, preferenceStorage, startAccountPreferenceSync,
} from './account-preference-storage'
import { CONSENT_VERSION, consentFromCookie, type CookieConsent } from './cookie-consent'

const g = globalThis as any
let values: Map<string, string>
let cookies: Map<string, string>
let calls: Array<{ method: string; body: any }>
let server: Record<string, { entries: Record<string, any>; consent: CookieConsent | null }>
let user: string
let offline: boolean
const original = new Map<string, PropertyDescriptor | undefined>()
const choice = (updatedAt: number, allow = false): CookieConsent => ({
  version: CONSENT_VERSION, updatedAt, analytics: allow, marketing: allow, device: allow,
})
const tick = () => new Promise(resolve => setTimeout(resolve, 15))

beforeEach(() => {
  for (const key of ['window', 'document', 'location', 'fetch', 'StorageEvent']) original.set(key, Object.getOwnPropertyDescriptor(g, key))
  values = new Map(); cookies = new Map(); calls = []; server = {}; user = 'alice'; offline = false
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, String(value)),
    removeItem: (key: string) => values.delete(key),
    key: (index: number) => [...values.keys()][index] ?? null,
    get length() { return values.size },
  }
  const win = new EventTarget() as any
  win.localStorage = store
  Object.defineProperty(g, 'window', { configurable: true, value: win })
  Object.defineProperty(g, 'location', { configurable: true, value: { protocol: 'https:' } })
  Object.defineProperty(g, 'StorageEvent', { configurable: true, value: class extends Event {
    key: string; newValue: string | null
    constructor(type: string, options: any) { super(type); this.key = options.key; this.newValue = options.newValue }
  } })
  const doc = {}
  Object.defineProperty(doc, 'cookie', {
    get: () => [...cookies].map(([key, value]) => `${key}=${value}`).join('; '),
    set: (value: string) => {
      const [pair] = value.split(';')
      const at = pair.indexOf('=')
      if (/Max-Age=0(?:;|$)/.test(value)) cookies.delete(pair.slice(0, at))
      else cookies.set(pair.slice(0, at), pair.slice(at + 1))
    },
  })
  Object.defineProperty(g, 'document', { configurable: true, value: doc })
  Object.defineProperty(g, 'fetch', { configurable: true, value: async (_url: string, options: any) => {
    calls.push({ method: options.method, body: options.body ? JSON.parse(options.body) : null })
    if (offline) throw new Error('offline')
    const data = server[user] ||= { entries: {}, consent: null }
    if (options.method === 'PATCH') {
      const body = JSON.parse(options.body)
      if (body.userId !== user) return { ok: false, status: 409 }
      data.entries = mergePreferenceEntries(body.entries || {}, data.entries)
      data.consent = newestConsent(body.consent || null, data.consent)
    }
    return { ok: true, json: async () => ({ userId: user, ...data, source: 'database' }) }
  } })
  deactivateAccountPreferences()
})
afterEach(async () => {
  await tick()
  deactivateAccountPreferences()
  for (const [key, descriptor] of original) {
    if (descriptor) Object.defineProperty(g, key, descriptor)
    else delete g[key]
  }
})

test('newest consent preserves withdrawal and intersects equal-time grants', () => {
  const now = Date.now()
  assert.equal(newestConsent(choice(now), choice(now - 1, true))?.analytics, false)
  assert.equal(newestConsent(choice(now, true), choice(now))?.analytics, false)
})

test('a fresh device hydrates account settings and consent before consumers read', async () => {
  server.alice = { entries: { 'derma-live-voice': { value: 'joshua', updatedAt: Date.now() - 10 } }, consent: choice(Date.now() - 10) }
  await activateAccountPreferences('alice')
  assert.equal(preferenceStorage.getItem('derma-live-voice'), 'joshua')
  assert.equal(consentFromCookie(g.document.cookie)?.analytics, false)
  assert.equal(cookies.has('ds_consent'), true)
})

test('newer browser withdrawal beats an older account acceptance', async () => {
  const now = Date.now()
  server.alice = { entries: {}, consent: choice(now - 100, true) }
  installConsent(choice(now))
  await activateAccountPreferences('alice'); await tick()
  assert.equal(server.alice.consent?.analytics, false)
})

test('sign-out and direct account switches do not lend consent or AI facts to another account', async () => {
  server.alice = { entries: { 'derma-ai-memories': { value: '{"memories":["Alice"]}', updatedAt: Date.now() - 1 } }, consent: choice(Date.now() - 1, true) }
  await activateAccountPreferences('alice'); await tick()
  user = 'bob'
  await activateAccountPreferences('bob'); await tick()
  assert.equal(preferenceStorage.getItem('derma-ai-memories'), null)
  assert.equal(consentFromCookie(g.document.cookie), null)
  assert.equal(server.bob.consent, null)
  deactivateAccountPreferences()
  assert.equal(preferenceStorage.getItem('derma-account-consent'), null)
})

test('offline withdrawal survives sign-out and wins on the same account next time', async () => {
  server.alice = { entries: {}, consent: choice(Date.now() - 100, true) }
  await activateAccountPreferences('alice'); await tick()
  offline = true
  const withdrawal = choice(Date.now())
  installConsent(withdrawal); await persistAccountConsent(withdrawal)
  deactivateAccountPreferences()
  offline = false
  await activateAccountPreferences('alice'); await tick()
  assert.equal(server.alice.consent?.analytics, false)
})

test('unattributed legacy private facts and grants are quarantined, never attributed', async () => {
  values.set('derma-ai-memories', '{"memories":["private legacy fact"]}')
  values.set('derma-account-consent', 'granted')
  values.set('derma-ai-permissions', '{"wallet":true}')
  await activateAccountPreferences('alice'); await tick()
  assert.equal(preferenceStorage.getItem('derma-ai-memories'), null)
  assert.equal(preferenceStorage.getItem('derma-account-consent'), null)
  assert.match(values.get('ds.preferences.unattributed.v1')!, /private legacy fact/)
  assert.equal(JSON.stringify(server.alice).includes('private legacy fact'), false)
})

test('undated legacy appearance does not overwrite existing database settings', async () => {
  values.set('derma-live-voice', 'legacy')
  server.alice = { entries: { 'derma-live-voice': { value: 'account', updatedAt: 10 } }, consent: null }
  await activateAccountPreferences('alice'); await tick()
  assert.equal(preferenceStorage.getItem('derma-live-voice'), 'account')
})

test('legacy celebration history is imported only into its named account, never the anonymous or another account bucket', async () => {
  values.set('ds_bday_seen_alice_2027', '1')
  values.set('ds_bday_seen_bob_2027', '1')
  values.set('ds_bday_seen_anon_2027', '1')
  await activateAccountPreferences('alice'); await tick()
  assert.equal(server.alice.entries.ds_bday_seen_alice_2027.value, '1')
  assert.equal(server.alice.entries.ds_bday_seen_bob_2027, undefined)
  assert.equal(server.alice.entries.ds_bday_seen_anon_2027, undefined)
  user = 'bob'
  await activateAccountPreferences('bob'); await tick()
  assert.equal(server.bob.entries.ds_bday_seen_bob_2027.value, '1')
  assert.equal(server.bob.entries.ds_bday_seen_alice_2027, undefined)
})

test('account writes are scoped and deletions persist as timestamped tombstones', async () => {
  await activateAccountPreferences('alice'); await tick()
  preferenceStorage.setItem('derma-account-consent', 'granted'); await tick()
  preferenceStorage.removeItem('derma-account-consent'); await tick()
  assert.equal(server.alice.entries['derma-account-consent'].value, null)
  assert.equal(calls.filter(call => call.method === 'PATCH').every(call => call.body.userId === 'alice'), true)
})

test('device sound, launcher position and drafts never enter the account API', async () => {
  await activateAccountPreferences('alice'); await tick()
  const count = calls.length
  for (const key of ['derma:notify-sound', 'dermaspace-sound-muted', 'derma-launcher-pos', 'derma-shake-feedback', 'derma-ai-haptics', 'dermaspace.booking-draft.v1']) {
    preferenceStorage.setItem(key, 'device')
    assert.equal(values.get(key), 'device')
  }
  await tick()
  assert.equal(calls.length, count)
})

test('corrupt scoped cache and unavailable schema fall back without breaking the site', async () => {
  values.set('ds.account-preferences.v1:alice', '{broken')
  offline = true
  await activateAccountPreferences('alice')
  preferenceStorage.setItem('derma-live-voice', 'offline-choice')
  assert.equal(preferenceStorage.getItem('derma-live-voice'), 'offline-choice')
})

test('restricted browser storage still supports in-memory account preferences', async () => {
  Object.defineProperty(g.window, 'localStorage', { get() { throw new Error('blocked') } })
  await activateAccountPreferences('alice')
  preferenceStorage.setItem('derma-live-voice', 'memory-choice')
  assert.equal(preferenceStorage.getItem('derma-live-voice'), 'memory-choice')
})

test('restricted storage cannot hand one account consent cookie to another account', async () => {
  Object.defineProperty(g.window, 'localStorage', { get() { throw new Error('blocked') } })
  server.alice = { entries: {}, consent: choice(Date.now() - 100, true) }
  await activateAccountPreferences('alice'); await tick()
  assert.equal(consentFromCookie(g.document.cookie)?.analytics, true)
  deactivateAccountPreferences()
  assert.equal(consentFromCookie(g.document.cookie), null)
  user = 'bob'
  await activateAccountPreferences('bob'); await tick()
  assert.equal(server.bob.consent, null)
})

test('reconnect reconciles newer remote master-grant tombstones and notifies consumers', async () => {
  server.alice = { entries: { 'derma-account-consent': { value: 'granted', updatedAt: Date.now() - 100 } }, consent: null }
  await activateAccountPreferences('alice'); await tick()
  const stop = startAccountPreferenceSync()
  const seen: Array<string | null> = []
  g.window.addEventListener('storage', (event: any) => {
    if (event.key === 'derma-account-consent') seen.push(event.newValue)
  })
  server.alice.entries['derma-account-consent'] = { value: null, updatedAt: Date.now() }
  g.window.dispatchEvent(new Event('online')); await tick()
  assert.equal(preferenceStorage.getItem('derma-account-consent'), null)
  assert.deepEqual(seen, [null])
  stop()
})
