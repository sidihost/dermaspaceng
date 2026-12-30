import test from 'node:test'
import assert from 'node:assert/strict'
import { isPastNoticePeriod, lagosToday, visitStart } from './visit-notice'

const visit = { date: '2027-01-07', time: '14:30', status: 'confirmed' }

test('a visit can be changed online until 12 hours before it starts in Lagos', () => {
  // 14:30 in Lagos is 13:30 UTC, so the door closes at 01:30 UTC.
  assert.equal(isPastNoticePeriod(visit, new Date('2027-01-07T01:29:00Z')), false)
  assert.equal(isPastNoticePeriod(visit, new Date('2027-01-07T01:31:00Z')), true)
  assert.equal(isPastNoticePeriod(visit, new Date('2027-01-08T09:00:00Z')), true)
})

test('an unpaid visit can always be dropped, and an unreadable time never locks one', () => {
  const late = new Date('2027-01-07T12:00:00Z')
  assert.equal(isPastNoticePeriod({ ...visit, status: 'pending' }, late), false)
  assert.equal(isPastNoticePeriod({ ...visit, time: 'soon' }, late), false)
  assert.equal(visitStart('2027-01-07', '14:30:00')?.toISOString(), '2027-01-07T13:30:00.000Z')
})

test('the Lagos day turns at 23:00 UTC', () => {
  assert.equal(lagosToday(new Date('2026-12-29T22:59:00Z')), '2026-12-29')
  assert.equal(lagosToday(new Date('2026-12-29T23:00:00Z')), '2026-12-30')
})
