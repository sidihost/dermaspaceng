import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bucketLoginHours, dayLabel, formatClockHour } from './login-clock'

const utcHour = (at: string) => new Date(at).getUTCHours()

test('a rolling day lands on the clock and keeps its totals', () => {
  const out = bucketLoginHours(
    [
      { at: '2026-12-25T14:00:00Z', signins: 2, failed: 1 },
      { at: '2026-12-26T00:00:00Z', signins: 1, failed: 0 },
      { at: '2026-12-26T14:00:00Z', signins: 3, failed: 0 },
    ],
    utcHour,
  )
  assert.equal(out.length, 24)
  assert.deepEqual(out[14], { signins: 5, failed: 1 })
  assert.deepEqual(out[0], { signins: 1, failed: 0 })
  assert.equal(
    out.reduce((n, h) => n + h.signins, 0),
    6,
  )
})

test('clock hours read naturally', () => {
  assert.deepEqual([0, 9, 12, 23].map(formatClockHour), ['12am', '9am', '12pm', '11pm'])
})

test('days are named from the calendar, not from 24-hour gaps', () => {
  const now = new Date(2026, 11, 26, 0, 30)
  assert.equal(dayLabel(new Date(2026, 11, 26, 0, 5).toISOString(), now), 'Today')
  assert.equal(dayLabel(new Date(2026, 11, 25, 23, 55).toISOString(), now), 'Yesterday')
  assert.equal(dayLabel(new Date(2026, 11, 24, 12).toISOString(), now), 'Thursday 24 December')
})
