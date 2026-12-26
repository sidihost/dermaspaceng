import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { SERVICES_CATALOG } from '@/lib/services-catalog'
import {
  JOBS,
  PREVIEW_SLOTS,
  PREVIEW_TIME,
  TREATMENTS,
  endTime,
  jobScript,
  nextOpenDays,
} from './preview-data'
import { applyCatalog } from './use-live-treatments'

test('every previewed treatment matches the services catalog', () => {
  for (const pick of Object.values(TREATMENTS)) {
    const live = SERVICES_CATALOG.find((c) => c.slug === pick.categorySlug)?.treatments.find(
      (t) => t.id === pick.id,
    )
    assert.ok(live, `${pick.id} is not in the catalog`)
    assert.equal(pick.name, live.name)
    assert.equal(pick.naira, live.priceFrom)
    assert.equal(pick.minutes, parseInt(live.duration, 10))
  }
})

test('prices changed in admin reach the preview', () => {
  const catalog = structuredClone(SERVICES_CATALOG)
  const facial = catalog[0].treatments.find((t) => t.id === TREATMENTS.facial.id)!
  facial.priceFrom = 81000
  facial.duration = '75 mins'
  const out = applyCatalog(catalog)
  assert.equal(out.facial.naira, 81000)
  assert.equal(out.facial.minutes, 75)
  assert.equal(out.massage.naira, TREATMENTS.massage.naira)
  assert.deepEqual(applyCatalog(undefined), TREATMENTS)
})

test('Derma AI steps use real tools and the wording of the live chat', () => {
  const route = readFileSync('app/api/chat/route.ts', 'utf8')
  const chat = readFileSync('components/shared/derma-ai.tsx', 'utf8')
  for (const step of JOBS.flatMap((j) => j.steps)) {
    assert.match(route, new RegExp(`\\b${step.tool}: tool\\(`), step.tool)
    assert.ok(chat.includes(`'${step.label}'`), step.label)
  }
})

test('preview days are open days in Ikoyi, in the future, never on a holiday', () => {
  const from = Date.UTC(2026, 11, 1)
  for (let i = 0; i < 400; i++) {
    const now = new Date(from + i * 86_400_000)
    const days = nextOpenDays(now)
    assert.equal(days.length, 5)
    for (const d of days) {
      const weekday = new Date(`${d.iso}T00:00:00Z`).getUTCDay()
      assert.ok(weekday >= 2, `${d.iso} is a closed day`)
      assert.ok(d.iso > now.toISOString().slice(0, 10))
      assert.ok(!['12-25', '12-26', '01-01'].includes(d.iso.slice(5)))
    }
    const { ask } = jobScript('move', days)
    assert.ok(ask.includes(days[2].long))
  }
})

test('days follow Lagos time around midnight', () => {
  // 23:30 UTC on Monday is already Tuesday in Lagos, so the next day is Wednesday.
  assert.equal(nextOpenDays(new Date('2027-02-01T23:30:00Z'))[0].iso, '2027-02-03')
  assert.equal(nextOpenDays(new Date('2027-02-01T22:30:00Z'))[0].iso, '2027-02-02')
})

test('times', () => {
  assert.ok(PREVIEW_SLOTS.includes(PREVIEW_TIME))
  assert.equal(endTime('14:30', 60), '15:30')
  assert.equal(endTime('10:00', 95), '11:35')
})
