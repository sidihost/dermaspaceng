import assert from 'node:assert/strict'
import test from 'node:test'
import type { BookingDraft } from '@/components/booking/wizard/use-booking-draft'
import { EVERY_DAY, nextOpenDays } from './preview-data'
import { visitDraft } from './start-visit'

test('the selected live branch leads to Services with no invented treatment or slot', () => {
  const draft = visitDraft('new-branch', null)!
  assert.equal(draft.locationId, 'new-branch')
  assert.equal(draft.step, 'services')
  assert.deepEqual(draft.services, [])
  assert.equal(draft.date, null)
  assert.equal(draft.time, null)
})

const saved: BookingDraft = {
  ...visitDraft('ikoyi', null)!,
  step: 'review',
  services: [{ categoryId: 'cat', categoryName: 'Body', treatmentId: 'test',
    treatmentName: 'Massage', priceKobo: 100000, duration: 60 }],
  customerName: 'Ada',
  date: '2027-01-05',
  time: '14:30',
  savedAt: 1,
}

test('continuing at the same branch does not overwrite an advanced draft', () => {
  for (const step of ['review', 'datetime', 'services'] as const) {
    assert.equal(visitDraft('ikoyi', { ...saved, step }), null)
  }
})

test('a draft at Location advances exactly one step', () => {
  const draft = visitDraft('ikoyi', { ...saved, step: 'location' })
  assert.deepEqual(draft, { ...saved, step: 'services' })
})

test('changing branch clears incompatible choices, not contact details', () => {
  const draft = visitDraft('vi', saved)!
  assert.equal(draft.step, 'services')
  assert.equal(draft.locationId, 'vi')
  assert.equal(draft.customerName, 'Ada')
  assert.deepEqual(draft.services, [])
  assert.equal(draft.date, null)
  assert.equal(draft.time, null)
  assert.equal(draft.voucher, null)
})

test('preview dates skip New Year and other closed days', () => {
  const [day] = nextOpenDays(new Date('2026-12-31T12:00:00Z'), 5, EVERY_DAY)
  assert.equal(day.iso, '2027-01-02')
  const days = nextOpenDays(new Date('2027-02-06T12:00:00Z'), 5)
  assert.equal(days[0].long, 'Tuesday')
  assert.ok(days.every((d) => !['Sunday', 'Monday'].includes(d.long)))
})
