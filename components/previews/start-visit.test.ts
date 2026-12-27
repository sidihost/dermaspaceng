import assert from 'node:assert/strict'
import test from 'node:test'
import { SERVICES_CATALOG } from '@/lib/services-catalog'
import type { BookingDraft } from '@/components/booking/wizard/use-booking-draft'
import { EVERY_DAY, nextOpenDays, TREATMENTS } from './preview-data'
import { visitDraft } from './start-visit'

test('a homepage pick opens booking on the time step with the live price', () => {
  for (const pick of [TREATMENTS.facial, TREATMENTS.massage, TREATMENTS.pedicure]) {
    for (const branch of ['vi', 'ikoyi']) {
      const draft = visitDraft(branch, pick, SERVICES_CATALOG, null)
      assert.equal(draft.step, 'datetime')
      assert.equal(draft.locationId, branch)
      assert.equal(draft.services[0].treatmentId, pick.id)
      assert.equal(draft.services[0].priceKobo, pick.naira * 100)
      assert.equal(draft.services[0].duration, pick.minutes)
    }
  }
})

test('a treatment with session lengths carries the chosen length', () => {
  const [service] = visitDraft('vi', TREATMENTS.massage, SERVICES_CATALOG, null).services
  assert.ok(service.variantId)
  assert.ok(service.variantLabel)
})

test('a treatment that is missing or not at the branch goes to the treatment step', () => {
  assert.equal(visitDraft('vi', TREATMENTS.facial, undefined, null).step, 'services')
  const catalog = structuredClone(SERVICES_CATALOG)
  const facial = catalog
    .find((c) => c.slug === TREATMENTS.facial.categorySlug)!
    .treatments.find((t) => t.id === TREATMENTS.facial.id)!
  facial.availableLocations = ['ikoyi']
  const draft = visitDraft('vi', TREATMENTS.facial, catalog, null)
  assert.equal(draft.step, 'services')
  assert.deepEqual(draft.services, [])
})

test('contact details survive, the old date and voucher do not', () => {
  const saved = {
    ...visitDraft('ikoyi', TREATMENTS.facial, SERVICES_CATALOG, null),
    customerName: 'Ada',
    date: '2027-01-05',
    time: '14:30',
    savedAt: 1,
  } as BookingDraft
  const draft = visitDraft('vi', TREATMENTS.pedicure, SERVICES_CATALOG, saved)
  assert.equal(draft.customerName, 'Ada')
  assert.equal(draft.date, null)
  assert.equal(draft.time, null)
  assert.equal(draft.voucher, null)
})

test('the day picked on the homepage reaches the booking', () => {
  const [day] = nextOpenDays(new Date('2027-02-05T12:00:00Z'), 5, EVERY_DAY)
  assert.equal(day.iso, '2027-02-06')
  assert.equal(visitDraft('vi', TREATMENTS.facial, SERVICES_CATALOG, null, day.iso).date, '2027-02-06')
  assert.equal(visitDraft('vi', TREATMENTS.facial, SERVICES_CATALOG, null).date, null)
})

test('Ikoyi offers only the days it opens', () => {
  const days = nextOpenDays(new Date('2027-02-06T12:00:00Z'), 5)
  assert.equal(days[0].long, 'Tuesday')
  assert.ok(days.every((d) => !['Sunday', 'Monday'].includes(d.long)))
})
