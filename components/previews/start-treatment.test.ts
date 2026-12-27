import assert from 'node:assert/strict'
import test from 'node:test'
import type { BookingDraft } from '@/components/booking/wizard/use-booking-draft'
import { treatmentDraft } from './start-treatment'

const facial = { categoryId: 'facial', categoryName: 'Facials', treatmentId: 'glow', treatmentName: 'Glow Facial', duration: 60, priceKobo: 4_500_000 }
const massage = { ...facial, categoryId: 'body', treatmentId: 'deep', treatmentName: 'Deep Tissue' }

test('a fresh visitor lands on choosing a time with what they tapped', () => {
  const draft = treatmentDraft('vi', facial, null)!
  assert.equal(draft.step, 'datetime')
  assert.equal(draft.locationId, 'vi')
  assert.deepEqual(draft.services, [facial])
  assert.equal(draft.date, null)
})

const saved: BookingDraft = {
  ...treatmentDraft('vi', facial, null)!,
  step: 'review', date: '2027-01-05', time: '14:30', customerName: 'Ada', savedAt: 1,
}

test('the same visit already under way is resumed, not reset', () => {
  assert.equal(treatmentDraft('vi', facial, saved), null)
})

test('another treatment at the same branch is added and the time chosen again', () => {
  const draft = treatmentDraft('vi', massage, saved)!
  assert.deepEqual(draft.services, [facial, massage])
  assert.equal(draft.time, null)
  assert.equal(draft.customerName, 'Ada')
})

test('another branch starts over but keeps contact details', () => {
  const draft = treatmentDraft('ikoyi', massage, saved)!
  assert.deepEqual(draft.services, [massage])
  assert.equal(draft.locationId, 'ikoyi')
  assert.equal(draft.customerName, 'Ada')
})
