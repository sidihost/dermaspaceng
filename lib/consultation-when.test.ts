import test from 'node:test'
import assert from 'node:assert/strict'
import { branchLabel, parseAppointment } from './consultation-when'

test('appointment keeps its calendar day from every shape the APIs return', () => {
  const plain = parseAppointment('2026-12-28', '10:00 AM')
  assert.equal(plain?.day, '28')
  assert.equal(plain?.weekday, 'Monday')
  assert.equal(plain?.time, '10:00 AM')
  assert.deepEqual(parseAppointment('2026-12-28 10:00 AM'), plain)
  assert.deepEqual(parseAppointment('2026-12-28T00:00:00.000Z', '10:00 AM'), plain)
})

test('missing or broken dates give no appointment instead of Invalid Date', () => {
  assert.equal(parseAppointment(null, '10:00 AM'), null)
  assert.equal(parseAppointment('soon'), null)
  assert.equal(parseAppointment('2026-99-99'), null)
})

test('branch codes read as names', () => {
  assert.equal(branchLabel('vi'), 'Victoria Island')
  assert.equal(branchLabel('Ikoyi'), 'Ikoyi')
  assert.equal(branchLabel('Home visit'), 'Home visit')
  assert.equal(branchLabel(null), null)
})
