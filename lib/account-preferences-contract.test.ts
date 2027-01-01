import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { ACCOUNT_PREFERENCE_KEYS, isAccountPreferenceKey, parsePreferenceEntries } from './account-preferences-contract'
import * as contract from './account-preferences-contract'
import * as consentContract from './cookie-consent'

const now = Date.now()
const entry = (value: string | null = 'yes', updatedAt = now) => ({ value, updatedAt })
test('audited static and bounded dynamic keys only; excludes credentials and other app state', () => {
  for (const key of [...ACCOUNT_PREFERENCE_KEYS, 'feature-intro:example-v2',
    'ds_bday_seen_user-1_2027', 'ds_xmas_seen_user-1_2027', 'ds_ny_seen_user-1_2027']) {
    assert.equal(isAccountPreferenceKey(key), true, key)
  }
  for (const key of ['token', '__proto__', 'ds.cookies.preferences', 'feature-intro:',
    `feature-intro:${'a'.repeat(101)}`, 'feature-intro:bad/key', 'dermaspace-tour-',
    'ds_bday_seen_user_27', 'ds_other_seen_user_2027', 'derma-notify-sound-enabled',
    'dermaspace-site-banners-dismissed', 'derma-ai-haptics', 'derma-shake-feedback',
    'derma:notify-sound', 'dermaspace-sound-muted', 'dermaspace-tour-user-1',
    'dermaspace_dashboard_tour_seen']) assert.equal(isAccountPreferenceKey(key), false, key)
})
test('values are opaque strings, null is a retained timestamped tombstone', () => {
  const entries = { 'derma-ai-prefs': entry('not-json'), 'derma-ai-memories': entry(null) }
  assert.deepEqual(parsePreferenceEntries(entries, now), entries)
  assert.deepEqual(parsePreferenceEntries({}, now), {})
})
test('reject malformed containers, keys, values, timestamps, extra properties and excessive entries', () => {
  const badEntries = [
    null, [], 'x', { token: entry() },
    ...[null, [], {}, { value: true, updatedAt: now }, { value: {}, updatedAt: now },
      { value: 'x' }, { updatedAt: now }, { ...entry(), extra: 1 },
      ...[-1, NaN, Infinity, now + 1, now - 0.5, '1', null].map(updatedAt => ({ value: 'x', updatedAt })),
    ].map(value => ({ 'derma-ai-prefs': value })),
    Object.fromEntries(Array.from({ length: 101 }, (_, i) => [`feature-intro:${i}`, entry()])),
  ]
  for (const input of badEntries) assert.equal(parsePreferenceEntries(input, now), null)
})
test('limits are UTF-8 bytes for each value and the aggregate encoded body', () => {
  assert.ok(parsePreferenceEntries({ 'derma-ai-prefs': entry('x'.repeat(16 * 1024)) }, now))
  assert.equal(parsePreferenceEntries({ 'derma-ai-prefs': entry('x'.repeat(16 * 1024 + 1)) }, now), null)
  assert.equal(parsePreferenceEntries({ 'derma-ai-prefs': entry('😀'.repeat(4097)) }, now), null)
  assert.equal(parsePreferenceEntries(Object.fromEntries(Array.from({ length: 4 }, (_, i) =>
    [`feature-intro:${i}`, entry('x'.repeat(16 * 1024))])), now), null)
})

const routeSource = readFileSync('app/api/user/browser-preferences/route.ts', 'utf8')
function mockRoute(options: { user?: { id: string } | null; configured?: boolean; fail?: boolean; rows?: unknown[] } = {}) {
  const calls: Array<{ sql: string; params: unknown[] }> = []
  const module = { exports: {} as { GET: () => Promise<Response>; PATCH: (r: Request) => Promise<Response> } }
  const dependencies: Record<string, unknown> = {
    'next/server': { NextResponse: { json: (body: unknown, init: ResponseInit) => Response.json(body, init) } },
    'node:crypto': { randomUUID: () => 'fixture-id' },
    '@/lib/auth': { getCurrentUser: async () => options.user === undefined ? { id: 'alice' } : options.user },
    '@/lib/db': {
      isDatabaseConfigured: () => options.configured !== false,
      query: async (sql: string, params: unknown[]) => {
        calls.push({ sql, params })
        if (options.fail) throw new Error('Unavailable schema/database')
        return { rows: options.rows ?? [] }
      },
    },
    '@/lib/cookie-consent': consentContract,
    '@/lib/account-preferences-contract': contract,
  }
  const js = ts.transpileModule(routeSource, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText
  runInNewContext(js, {
    module, exports: module.exports, require: (name: string) => {
      assert.ok(name in dependencies, `unexpected dependency ${name}`)
      return dependencies[name]
    },
    TextDecoder, TextEncoder, URL, Date,
  })
  return { route: module.exports, calls }
}
function patch(body: unknown, origin?: string) {
  return new Request('https://example.com/api/user/browser-preferences', {
    method: 'PATCH', headers: origin === undefined ? {} : { origin },
    body: JSON.stringify(body),
  })
}
const validPatch = () => ({ userId: 'alice', entries: { 'derma-ai-prefs': entry('value', Date.now() - 1) } })
test('GET authenticates, is no-store, returns missing-row defaults and fails to browser on unavailable DB/schema', async () => {
  const { route, calls } = mockRoute()
  const result = await route.GET()
  assert.equal(result.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await result.json(), { userId: 'alice', entries: {}, consent: null, source: 'database' })
  assert.equal(JSON.stringify(calls[0].params), JSON.stringify(['alice']))
  assert.equal((await mockRoute({ user: null }).route.GET()).status, 401)
  for (const options of [{ configured: false }, { fail: true }]) {
    const result = await mockRoute(options).route.GET()
    assert.equal(result.status, 503)
    assert.deepEqual(await result.json(), { source: 'browser' })
  }
})
test('PATCH rejects cross-account queues, foreign origins, invalid bodies and invalid consent without writes', async () => {
  const { route, calls } = mockRoute()
  const cases: Array<[unknown, number, string?]> = [
    [{ ...validPatch(), userId: 'bob' }, 409],
    [validPatch(), 403, 'https://evil.example'],
    [validPatch(), 403, 'null'],
    [validPatch(), 403, ''],
    [{ userId: 'alice', entries: { token: entry() } }, 400],
    [{ userId: 'alice', consent: { version: 0 } }, 400],
    [{ userId: 'alice', consent: null }, 400],
    [{ userId: 'alice' }, 400],
    [{ ...validPatch(), extra: true }, 400],
    [null, 400],
    [{ ...validPatch(), padding: 'x'.repeat(65536) }, 413],
  ]
  for (const [body, status, origin] of cases) {
    const result = await route.PATCH(patch(body, origin))
    assert.equal(result.status, status)
    assert.equal(result.headers.get('cache-control'), 'no-store')
  }
  assert.equal(calls.length, 0)
  assert.equal((await mockRoute({ user: null }).route.PATCH(patch(validPatch()))).status, 401)
})
test('PATCH uses one atomic parameterized upsert, returns winning records, and allows absent/same origin', async () => {
  const winning = { 'derma-ai-prefs': entry('existing-winner', Date.now() - 1) }
  const consent = { ...consentContract.NO_OPTIONAL_CONSENT, version: consentContract.CONSENT_VERSION, updatedAt: Date.now() - 1 }
  for (const origin of [undefined, 'https://example.com']) {
    const { route, calls } = mockRoute({ rows: [{ browser_preferences: winning, cookie_consent: consent }] })
    const result = await route.PATCH(patch({ ...validPatch(), consent }, origin))
    assert.equal(result.status, 200)
    assert.deepEqual(await result.json(), { userId: 'alice', entries: winning, consent, source: 'database' })
    assert.equal(calls.length, 1)
    assert.equal(calls[0].params[1], 'alice')
    assert.match(calls[0].sql, /ON CONFLICT \(user_id\) DO UPDATE SET/)
    assert.match(calls[0].sql, /ORDER BY key, .*DESC, priority ASC/)
    assert.match(calls[0].sql, /WHEN NOT current_valid THEN EXCLUDED.cookie_consent/)
    assert.match(calls[0].sql, /'analytics'.* AND /)
    assert.match(calls[0].sql, /RETURNING browser_preferences, cookie_consent/)
    assert.doesNotMatch(calls[0].sql, /(?:CREATE|ALTER|DROP)\s|notifications\s*=/i)
  }
})
test('PATCH reports storage limits and unavailable database without claiming persistence', async () => {
  assert.equal((await mockRoute().route.PATCH(patch(validPatch()))).status, 413)
  const result = await mockRoute({ fail: true }).route.PATCH(patch(validPatch()))
  assert.equal(result.status, 503)
  assert.deepEqual(await result.json(), { source: 'browser' })
})
test('migration adds exactly the two requested JSONB columns and requires explicit manual opt-in', () => {
  const sql = readFileSync('scripts/672-account-browser-preferences.sql', 'utf8')
  assert.match(sql, /current_setting\('dermaspace.apply_account_browser_preferences', true\)/)
  assert.match(sql, /browser_preferences JSONB NOT NULL DEFAULT '\{\}'::jsonb/)
  assert.match(sql, /cookie_consent JSONB/)
  assert.equal((sql.match(/ADD COLUMN/g) || []).length, 2)
  assert.doesNotMatch(routeSource, /\b(?:ALTER|CREATE|DROP)\s+(?:TABLE|COLUMN|FUNCTION)/i)
})
