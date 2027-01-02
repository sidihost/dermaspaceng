import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { load } from './helpers/route-module'
import * as contract from '../lib/session-replay'
import * as consent from '../lib/cookie-consent'
import * as sanitizer from '../lib/session-replay-sanitize'
import { replayFixture } from './helpers/session-replay-fixture'

function runtime(initial: (emit: (event: unknown) => void) => void, slow = false) {
  let emit: (event: unknown) => void = () => {}, stops = 0
  let release: (() => void) | undefined
  const timers: (() => void)[] = [], batches: any[][] = []
  const record: any = (options: any) => { emit = options.emit; initial(emit); return () => { stops++ } }
  record.addCustomEvent = (_tag: string, payload: unknown) => emit({ type: 5, timestamp: 1002, data: { tag: 'route', payload } })
  const cookie = `ds_consent=${encodeURIComponent(JSON.stringify({ version: 1, updatedAt: Date.now(), analytics: true, marketing: false, device: false }))}`
  const module = load('lib/session-replay-runtime.ts', {
    './cookie-consent': consent, './session-replay': contract, './session-replay-sanitize': sanitizer,
    '@rrweb/record': { record },
  }, {
    document: { cookie, visibilityState: 'visible', addEventListener() {}, removeEventListener() {} },
    location: { pathname: '/services', origin: 'https://dermaspaceng.com' },
    window: { setInterval(fn: () => void) { timers.push(fn); return timers.length }, addEventListener() {}, removeEventListener() {} },
    clearInterval() {}, queueMicrotask, Blob, CompressionStream, TextEncoder, Response, innerWidth: 390, innerHeight: 844,
    fetch: async (url: string, options: any) => {
      if (url.endsWith('/start')) return Response.json({ id: 'fixture', token: '0'.repeat(64) }, { status: 201 })
      if (url.endsWith('/config')) return Response.json({ enabled: true })
      const body = Buffer.from(await options.body.arrayBuffer())
      batches.push(JSON.parse(gunzipSync(body).toString()))
      if (slow && batches.length === 1) await new Promise<void>(resolve => { release = resolve })
      return Response.json({ accepted: true })
    },
  })
  return { controller: module.createReplayController(), emit: (event: unknown) => emit(event), timers, batches, stops: () => stops, release: () => release?.() }
}
const tick = () => new Promise(resolve => setImmediate(resolve))
async function until(condition: () => boolean) {
  for (let i = 0; i < 200; i++) { if (condition()) return; await tick() }
  assert.ok(condition(), 'asynchronous batch work completed')
}
test('slow upload and >4000-event burst drain in ordered server-valid batches', async () => {
  const r = runtime(emit => { for (const e of replayFixture().slice(0, 2)) emit(e) }, true)
  await r.controller.navigate('/services')
  r.timers[0]()
  await until(() => r.batches.length === 1)
  for (let i = 0; i < 5000; i++) r.emit({ type: 3, timestamp: 2000 + i, data: { source: 3, id: 1, x: 0, y: i } })
  r.release()
  await until(() => r.batches.length >= 2)
  await until(() => { r.timers[0](); return r.batches.flat().filter(e => e.type === 3).length === 5000 })
  assert.ok(r.batches.every(batch => batch.length <= contract.REPLAY_LIMITS.eventsPerBatch))
  const scrolls = r.batches.flat().filter(e => e.type === 3)
  assert.deepEqual(scrolls.map(e => e.data.y), Array.from({ length: 5000 }, (_, i) => i))
  r.controller.destroy()
  assert.equal(r.stops(), 1)
})
test('synchronous oversized initial snapshot stops rrweb immediately, not only on unmount', async () => {
  const r = runtime(emit => emit({
    type: 2, timestamp: 1000, data: { node: { type: 0, id: 1, childNodes: [
      { type: 3, id: 2, textContent: 'x'.repeat(contract.REPLAY_LIMITS.batchRaw) },
    ] } },
  }))
  await r.controller.navigate('/services')
  assert.equal(r.stops(), 1)
  assert.equal(r.batches.length, 0)
  r.controller.destroy()
  assert.equal(r.stops(), 1)
})
