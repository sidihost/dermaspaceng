import { existsSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/route-module'
import * as helpers from '../lib/auth-bootstrap-helpers'
import * as prefs from '../lib/customer-preferences'
import { createPreferenceSaver, type SaveResult } from '../lib/preference-saver'
import { describeAnswers, recommendTreatments } from '../lib/recommend-treatments'
import { SERVICES_CATALOG } from '../lib/services-catalog'

const answers = (patch: Partial<prefs.CustomerPreferences> = {}) => ({ ...prefs.EMPTY_PREFERENCES, ...patch })
const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms))

function route() {
  const writes: Array<{ text: string; values: unknown[] }> = []
  const sql = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('?').replace(/\s+/g, ' ')
    if (/FROM sessions/.test(text)) return [{ user_id: 'u1' }]
    if (/INSERT/.test(text)) writes.push({ text, values })
    return []
  }
  const module = load('app/api/user/preferences/route.ts', {
    'next/server': { NextResponse: { json: (body: unknown, init?: { status?: number }) => ({ body, status: init?.status ?? 200 }) } },
    'next/headers': { cookies: async () => ({ get: () => ({ value: 's1' }) }) },
    crypto: { randomUUID: () => 'new-id' },
    '@/lib/db': { sql },
    '@/lib/redis': { invalidateUserMe: async () => {} },
    '@/lib/auth-bootstrap-helpers': helpers,
    '@/lib/customer-preferences': prefs,
  })
  return { writes, post: (body: unknown) => module.POST({ json: async () => body }) }
}

test('the choices keep the exact words already in the database', () => {
  const values = (list: readonly { value: string }[]) => list.map((o) => o.value)
  assert.deepEqual(values(prefs.SKIN_TYPES).sort(), ['Combination', 'Dry', 'Normal', 'Oily', 'Sensitive'])
  assert.deepEqual(values(prefs.CONCERNS), ['Acne', 'Aging', 'Hyperpigmentation', 'Dullness', 'Dehydration', 'Uneven Texture'])
  assert.deepEqual(values(prefs.TREATMENTS), ['Facials', 'Body Treatments', 'Massages', 'Manicure & Pedicure', 'Waxing', 'Laser'])
  assert.deepEqual(values(prefs.BRANCHES), ['Victoria Island', 'Ikoyi'])
})

test('every treatment has its own drawing and every branch its photo', () => {
  const images = [...prefs.TREATMENTS, ...prefs.BRANCHES].map((o) => o.image)
  for (const image of images) assert.ok(existsSync(`public${image}`), image)
  assert.equal(new Set(images).size, images.length)
  assert.ok(prefs.TREATMENTS.every((o) => o.image.startsWith('/images/treatments-illustrated/')))
})

test('answers in other words line up with the choices, and unknown ones are kept', () => {
  assert.deepEqual(prefs.canonicalAnswers(['acne', 'Acne', ' ageing ', 'stretch marks', '']), ['Acne', 'Aging', 'stretch marks'])
  assert.equal(prefs.toCustomerPreferences({ preferredLocation: 'vi' }).preferredLocation, 'Victoria Island')
  assert.deepEqual(prefs.toCustomerPreferences(null), prefs.EMPTY_PREFERENCES)
})

test('saving one answer marks only that column to change', async () => {
  const { post, writes } = route()
  assert.equal((await post({ skinType: 'dry' })).status, 200)
  const flags = writes[0].values.filter((v) => typeof v === 'boolean')
  // notifications default, then skin type, concerns, services, branch, notifications
  assert.deepEqual(flags, [true, true, false, false, false, false])
  assert.ok(writes[0].values.includes('Dry'))
})

test('an empty answer clears it, and the old full form still saves', async () => {
  const { post, writes } = route()
  await post({ skinType: '', concerns: [], preferredServices: ['Facials'], preferredLocation: 'Ikoyi', notifications: false, skipped: false })
  assert.deepEqual(writes[0].values.filter((v) => typeof v === 'boolean'), [false, true, true, true, true, true])
})

test('bad input is refused and nothing is written', async () => {
  const { post, writes } = route()
  for (const body of [null, 'x', [], { skinType: 4 }, { concerns: 'Acne' }, { concerns: [1] }, { skinType: 'x'.repeat(51) }, { notifications: 'no' }]) {
    assert.equal((await post(body)).status, 400, JSON.stringify(body))
  }
  assert.equal(writes.length, 0)
})

test('quick taps save in order, one request at a time', async () => {
  const sent: prefs.PreferencePatch[] = []
  const statuses: string[] = []
  let release: (r: SaveResult) => void = () => {}
  const saver = createPreferenceSaver({
    initial: answers(), wait: 0, onStatus: (s) => statuses.push(s),
    send: (patch) => { sent.push(patch); return new Promise((r) => { release = r }) },
  })
  saver.change(answers({ skinType: 'Oily' }))
  await tick(5)
  saver.change(answers({ skinType: 'Dry' }))
  await tick(5)
  assert.deepEqual(sent, [{ skinType: 'Oily' }])
  release('ok')
  await tick(5)
  assert.deepEqual(sent[1], { skinType: 'Dry' })
  release('ok')
  await tick(5)
  assert.equal(statuses.at(-1), 'saved')
  assert.equal(saver.isPending(), false)
})

test('a failed save keeps the answers and sends them all on the next try', async () => {
  const sent: prefs.PreferencePatch[] = []
  const statuses: string[] = []
  const results: SaveResult[] = ['failed', 'ok']
  const saver = createPreferenceSaver({
    initial: answers(), wait: 0, onStatus: (s) => statuses.push(s),
    send: async (patch) => { sent.push(patch); return results.shift()! },
  })
  saver.change(answers({ skinType: 'Oily' }))
  await tick(5)
  assert.equal(statuses.at(-1), 'failed')
  saver.change(answers({ skinType: 'Oily', concerns: ['Acne'] }))
  await tick(5)
  assert.deepEqual(sent[1], { skinType: 'Oily', concerns: ['Acne'] })
  assert.equal(statuses.at(-1), 'saved')
})

const pick = (patch: Partial<prefs.CustomerPreferences>) => recommendTreatments(SERVICES_CATALOG, answers(patch))

test('every skin type and concern leads to real treatments with a reason', () => {
  const real = new Set(SERVICES_CATALOG.flatMap((c) => c.treatments.map((t) => t.id)))
  const cases = [
    ...prefs.SKIN_TYPES.map((o) => ({ skinType: o.value })),
    ...prefs.CONCERNS.map((o) => ({ concerns: [o.value] })),
    ...prefs.TREATMENTS.map((o) => ({ preferredServices: [o.value] })),
  ]
  for (const answer of cases) {
    const picks = pick(answer)
    assert.ok(picks.length > 0, JSON.stringify(answer))
    for (const p of picks) {
      assert.ok(real.has(p.id), p.id)
      // The link must open a page that exists, with or without a place on it.
      assert.ok(existsSync(`app${p.href.split('#')[0]}/page.tsx`), p.href)
      assert.match(p.reason, /^(For|You enjoy) /)
    }
    assert.equal(new Set(picks.map((p) => p.id)).size, picks.length)
  }
})

test('picks mix skin answers with what the customer enjoys', () => {
  const picks = pick({ skinType: 'Oily', concerns: ['Acne', 'Hyperpigmentation'], preferredServices: ['Massages', 'Waxing'] })
  assert.equal(picks.length, 6)
  assert.ok(picks.some((p) => p.reason === 'You enjoy massages'))
  assert.ok(picks.some((p) => p.reason === 'You enjoy waxing'))
  assert.ok(picks.some((p) => /acne/.test(p.reason)))
  assert.ok(picks.some((p) => /dark spots/.test(p.reason)))
})

test('sensitive skin is never pointed at a peel or microneedling', () => {
  const picks = pick({ skinType: 'Sensitive', concerns: ['Hyperpigmentation', 'Aging', 'Uneven Texture'], preferredServices: ['Facials'] })
  assert.ok(picks.length > 0)
  for (const p of picks) assert.doesNotMatch(p.name, /peel|microneedling|cosmelan/i)
})

test('a treatment only offered at the other branch is left out', () => {
  const catalog = [{ ...SERVICES_CATALOG[0], treatments: [{ ...SERVICES_CATALOG[0].treatments[1], availableLocations: ['vi'] }] }]
  assert.equal(recommendTreatments(catalog, answers({ concerns: ['Acne'], preferredLocation: 'Ikoyi' })).length, 0)
  assert.equal(recommendTreatments(catalog, answers({ concerns: ['Acne'], preferredLocation: 'Victoria Island' })).length, 1)
})

test('the section says which answers the treatments were chosen for', () => {
  const none = { skinType: '', concerns: [], preferredServices: [], preferredLocation: '' }
  assert.equal(describeAnswers({ ...none, skinType: 'Dry' }), 'dry skin')
  assert.equal(
    describeAnswers({ ...none, skinType: 'Combination', concerns: ['Acne', 'Hyperpigmentation'], preferredServices: ['Massages'] }),
    'acne, dark spots, combination skin and massages',
  )
})
