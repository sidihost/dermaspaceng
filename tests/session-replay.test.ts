import test from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { NextRequest } from 'next/server'
import { REPLAY_LIMITS, replayPath } from '../lib/session-replay'
import { replayAsset, replayCss, sanitizeReplayEvents } from '../lib/session-replay-sanitize'
import { decodeReplayBatch } from '../lib/session-replay-store'
import { createReplayHandlers } from '../lib/session-replay-http'
import { replayPlayerDocument } from '../lib/session-replay-player'

export function sampleEvents(at = 1000) {
  return [
    { type: 4, timestamp: at, data: { href: '/services', width: 390, height: 844 } },
    { type: 2, timestamp: at + 1, data: { node: { type: 0, id: 1, childNodes: [
      { type: 2, id: 2, tagName: 'html', attributes: {}, childNodes: [
        { type: 2, id: 3, tagName: 'head', attributes: {}, childNodes: [
          { type: 2, id: 4, tagName: 'style', attributes: {}, childNodes: [{ type: 3, id: 5, textContent: 'body{background:white;color:#40144d}h1{font-size:32px}', isStyle: true }] },
        ] },
        { type: 2, id: 6, tagName: 'body', attributes: {}, childNodes: [
          { type: 2, id: 7, tagName: 'h1', attributes: { class: 'heading', title: 'private-title', 'data-email': 'private-email', onclick: 'alert(1)' }, childNodes: [{ type: 3, id: 8, textContent: 'private-health-answer' }] },
          { type: 2, id: 9, tagName: 'input', attributes: { value: 'private-password' }, childNodes: [] },
          { type: 2, id: 10, tagName: 'script', attributes: {}, childNodes: [{ type: 3, id: 11, textContent: 'private-bootstrap-session' }] },
        ] },
      ] },
    ] }, initialOffset: { top: 0, left: 0 } } },
    { type: 5, timestamp: at + 2, data: { tag: 'route', payload: { path: '/services' } } },
    { type: 3, timestamp: at + 60000, data: { source: 2, type: 2, id: 7, x: 40, y: 80 } },
  ]
}

test('replay allows only public route shapes; no queries, fragments, encoded paths or personal areas', () => {
  for (const path of ['/', '/services', '/services/facial-treatments', '/blog/skin-basics', '/cookies']) assert.equal(replayPath(path), path)
  for (const path of ['/admin', '/staff', '/dashboard', '/dashboard/wallet', '/booking', '/consultation', '/free-consultation', '/survey', '/signin', '/reset-password', '/alice', '/blog/for-you', '/services?email=secret', '/services#secret', '/services/%61', '//evil.test', '/services/../signin', null, {}]) assert.equal(replayPath(path), null)
})
test('snapshot scrubbing removes text, scripts, inputs, private attributes and remote assets before upload', () => {
  const events = sampleEvents()
  const safe = JSON.stringify(sanitizeReplayEvents(events))
  assert.ok(!safe.includes('private-'))
  for (const name of ['onclick', 'data-email', 'value', 'bootstrap-session']) assert.ok(!safe.includes(`"${name}"`))
  assert.ok(safe.includes('font-size:32px'))
  assert.ok(safe.includes('heading'))
  assert.deepEqual(sanitizeReplayEvents(sanitizeReplayEvents(events)), sanitizeReplayEvents(events))
})
test('incremental mutations are scrubbed too; input, selection, logs, fonts, media and plugin events are discarded', () => {
  const safe = sanitizeReplayEvents([
    { type: 3, timestamp: 1, data: { source: 0, texts: [{ id: 8, value: 'private-chat-message' }], attributes: [{ id: 7, attributes: { title: 'private', href: '/verify?token=private', style: "color:red;background:url('https://evil.test/private')" } }], adds: [], removes: [] } },
    ...[5, 7, 9, 10, 11, 13, 14, 15].map(source => ({ type: 3, timestamp: 2, data: { source, text: 'private' } })),
    { type: 6, timestamp: 3, data: { payload: 'private-plugin' } },
    { type: 5, timestamp: 4, data: { tag: 'anything', payload: 'private' } },
    { type: 4, timestamp: 5, data: { href: '/signin?password=private' } },
  ])
  assert.equal(safe.length, 1)
  assert.ok(!JSON.stringify(safe).includes('private'))
  assert.ok(!JSON.stringify(safe).includes('evil.test'))
})
test('only local public asset paths survive; CSS cannot retain imports or remote URL values', () => {
  assert.equal(replayAsset('/images/spa.webp'), '/images/spa.webp')
  assert.equal(replayAsset('/_next/static/media/font.woff2'), '/_next/static/media/font.woff2')
  for (const path of ['/api/private', '/uploads/photo.png', '/avatars/customer.png', '/images/a.png?token=secret', 'https://outside.test/images/a.png', 'data:image/svg+xml,private', '/images/../../api/x.png']) assert.equal(replayAsset(path), null)
  const css = replayCss('@import "https://outside.test/x"; a{background:url(https://outside.test/a);content:"private"} b{background:url(/images/spa.webp)}')
  assert.ok(!css.includes('outside')); assert.ok(!css.includes('private')); assert.ok(css.includes('/images/spa.webp'))
  assert.ok(!replayCss('a{background:\\75rl(https://outside.test)}').includes('outside'))
  assert.equal(replayAsset('https://dermaspaceng.com/images/spa.webp', 'https://dermaspaceng.com'), '/images/spa.webp')
  assert.equal(replayAsset('https://evil.test/images/spa.webp', 'https://dermaspaceng.com'), null)
})
test('production linked CSS is inlined; Tailwind escapes and layout properties survive scrubbing', () => {
  const css = '.\\32 xl\\:flex{display:flex;justify-content:center;align-content:start;gap:1rem}'
  const safe = replayCss(css)
  assert.match(safe, /justify-content:center/)
  assert.match(safe, /align-content:start/)
  assert.match(safe, /gap:1rem/)
  assert.match(safe, /32 xl/)
  const events = sanitizeReplayEvents([{ type: 2, timestamp: 1, data: { node: {
    type: 2, id: 10, tagName: 'link', attributes: { rel: 'stylesheet', href: '/secret', _cssText: css }, childNodes: [],
  } } }])
  assert.equal(events[0].data.node.tagName, 'style')
  assert.ok(events[0].data.node.attributes._cssText.includes('justify-content'))
  assert.ok(!JSON.stringify(events).includes('/secret'))
})
test('blocked fields preserve only safe placeholder dimensions; omitted images do not show broken-image icons', () => {
  const events = sanitizeReplayEvents([
    { type: 2, timestamp: 1, data: { node: { type: 2, id: 1, tagName: 'form', attributes: { rr_width: '350px', rr_height: '560.5px', value: 'private' }, childNodes: [] } } },
    { type: 2, timestamp: 2, data: { node: { type: 2, id: 2, tagName: 'img', attributes: { src: 'https://outside.test/private.png' }, childNodes: [] } } },
  ])
  assert.equal(events[0].data.node.attributes.rr_width, '350px')
  assert.equal(events[0].data.node.attributes.rr_height, '560.5px')
  assert.equal(events[1].data.node.attributes.style, 'visibility:hidden')
  assert.deepEqual(sanitizeReplayEvents(events), events)
  assert.ok(!JSON.stringify(events).includes('private'))
})
test('gzip ingestion is bounded, sanitized again, monotonic and rejects malformed event trees', () => {
  const batch = decodeReplayBatch(gzipSync(JSON.stringify(sampleEvents())))
  assert.ok(!batch.raw.toString().includes('private-'))
  assert.throws(() => decodeReplayBatch(new Uint8Array([1, 2, 3])))
  assert.throws(() => decodeReplayBatch(gzipSync('x'.repeat(REPLAY_LIMITS.batchRaw + 1))))
  assert.throws(() => decodeReplayBatch(gzipSync(JSON.stringify(sampleEvents().reverse()))))
  assert.throws(() => sanitizeReplayEvents(new Array(REPLAY_LIMITS.eventsPerBatch + 1).fill({})))
  assert.throws(() => sanitizeReplayEvents([{ type: 2, timestamp: 1, data: { node: { type: 0, childNodes: [] } } }]))
})
test('player is an isolated data document with nonce CSP and cannot interpolate closing script tags', () => {
  const doc = replayPlayerDocument([{ type: 5, timestamp: 1, data: { tag: '</script><script>alert(1)</script>' } }], 'https://dermaspaceng.com')
  assert.match(doc.csp, /default-src 'none'/)
  assert.match(doc.csp, /connect-src 'none'/)
  assert.match(doc.csp, /form-action 'none'/)
  assert.ok(!doc.csp.includes("'unsafe-eval'"))
  assert.ok(!doc.html.includes('tag":"</script>'))
  assert.match(doc.html, /e.source!==parent\|\|e.origin!==location.origin/)
})
test('vendored player exactly matches the pinned rrweb package', () => {
  assert.deepEqual(readFileSync('public/vendor/rrweb-2.4.2.min.js'), readFileSync('node_modules/rrweb/dist/rrweb.umd.min.cjs'))
  const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
  assert.equal(manifest.dependencies.rrweb, '2.4.2')
  assert.equal(manifest.dependencies['@rrweb/record'], '2.4.2')
})

const consent = () => `ds_consent=${encodeURIComponent(JSON.stringify({ version: 1, updatedAt: Date.now(), analytics: true, marketing: false, device: false }))}`
function req(path = '/api/track/replay/start', method = 'POST', body?: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(`https://dermaspaceng.com${path}`, {
    method, headers: { origin: 'https://dermaspaceng.com', cookie: consent(), ...headers },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
}
function handlers(overrides: Record<string, any> = {}) {
  const calls: any[] = []
  const store: any = {
    settings: async () => { calls.push('settings'); return { available: true, enabled: true } },
    cleanup: async () => { calls.push('cleanup'); return 0 },
    start: async (input: unknown) => { calls.push(input); return { id: 'new', token: 'token' } },
    append: async () => 'accepted', list: async () => [], detail: async () => null,
    configure: async (input: unknown) => input, remove: async () => {},
    ...overrides.store,
  }
  return { calls, http: createReplayHandlers({ store, admin: overrides.admin || (async () => ({ id: 'admin', role: 'admin' })), currentUser: overrides.currentUser || (async () => ({ id: 'real-user', role: 'user' })) } as any) }
}
test('HTTP consent and same-origin gates precede body parsing, user lookup and database access', async () => {
  const { http, calls } = handlers()
  assert.equal((await http.start(req(undefined, 'POST', 'not-json', { cookie: '' }))).status, 204)
  assert.equal((await http.ingest(req(undefined, 'POST', 'not-json', { cookie: '' }))).status, 204)
  assert.deepEqual(await (await http.config(req('/api/track/replay/config', 'GET', undefined, { cookie: '' }))).json(), { enabled: false })
  assert.equal((await http.start(req(undefined, 'POST', {}, { origin: 'https://evil.test' }))).status, 403)
  assert.equal(calls.length, 0)
})
test('start resolves the customer on the server, rejects private routes and never records staff/admin browsing', async () => {
  const { http, calls } = handlers()
  const response = await http.start(req(undefined, 'POST', { path: '/services', width: 390, height: 844, userId: 'spoofed-user' }))
  assert.equal(response.status, 201)
  assert.deepEqual(calls[calls.length - 1], { userId: 'real-user', path: '/services', width: 390, height: 844 })
  assert.equal((await http.start(req(undefined, 'POST', { path: '/consultation', width: 390, height: 844 }))).status, 400)
  for (const role of ['admin', 'staff']) {
    const h = handlers({ currentUser: async () => ({ id: 'internal', role }) })
    assert.deepEqual(await (await h.http.start(req(undefined, 'POST', { path: '/', width: 390, height: 844 }))).json(), { enabled: false })
    assert.equal(h.calls.includes('cleanup'), false)
  }
})
test('every admin endpoint rejects non-admin callers before querying recordings', async () => {
  const { http, calls } = handlers({ admin: async () => { throw new Error('not admin') } })
  for (const invoke of [() => http.collection(req('/api/admin/recordings', 'GET')), () => http.configure(req()), () => http.detail(req(), 'bad'), () => http.remove(req(), 'bad')]) assert.equal((await invoke()).status, 401)
  assert.equal(calls.length, 0)
})
test('missing migration has a clear off state, invalid settings and cursors are rejected', async () => {
  const { http } = handlers({ store: { settings: async () => ({ available: false, enabled: false }) } })
  const result = await (await http.collection(req('/api/admin/recordings', 'GET'))).json()
  assert.equal(result.settings.available, false); assert.deepEqual(result.recordings, [])
  const h = handlers().http
  assert.equal((await h.collection(req('/api/admin/recordings?cursor=garbage', 'GET'))).status, 400)
  assert.equal((await h.collection(req('/api/admin/recordings?device=other', 'GET'))).status, 400)
  assert.equal((await h.configure(req('/api/admin/recordings', 'PATCH', { enabled: true, retentionDays: 999, dailyLimitMb: 5 }))).status, 400)
  assert.equal((await h.configure(req('/api/admin/recordings', 'PATCH', {}, { origin: 'https://evil.test' }))).status, 403)
})
test('recorder integration is lazy, masked and consent-aware; no hosted SDK or input recording is added', () => {
  const runtime = readFileSync('lib/session-replay-runtime.ts', 'utf8')
  assert.match(runtime, /import\('@rrweb\/record'\)/)
  assert.match(runtime, /maskAllInputs: true, maskTextSelector: '\*'/)
  assert.match(runtime, /recordCanvas: false, recordCrossOriginIframes: false/)
  assert.match(runtime, /seq\+\+; pending = null/)
  assert.match(runtime, /clearInterval\(timer\)/)
  assert.match(readFileSync('app/layout.tsx', 'utf8'), /<SessionReplayRecorder \/>/)
  assert.match(readFileSync('components/admin/sidebar.tsx', 'utf8'), /\/admin\/recordings/)
  assert.match(readFileSync('app/cookies/page.tsx', 'utf8'), /Our own session replay/)
})
