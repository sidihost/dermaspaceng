import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/route-module'
import * as slots from '../lib/consultation-slots'
import * as mode from '../lib/consultation-mode'

const loadBooking = (sql: any, configured = true) =>
  load('lib/consultation-booking.ts', {
    './db': { sql, isDatabaseConfigured: () => configured },
    './consultation-mode': mode,
    './consultation-slots': slots,
  })

test('legacy branches and 12/24-hour times normalise consistently', () => {
  for (const location of [
    'vi',
    ' VI ',
    'Victoria Island',
    'Victoria Island - 237b Muri Okunola St',
  ])
    assert.equal(slots.normalizeConsultationLocation(location), 'vi')
  for (const location of [
    'ikoyi',
    'Ikoyi',
    'Ikoyi - 9 Agbeke Rotinwa Cl, Dolphin Estate',
  ])
    assert.equal(slots.normalizeConsultationLocation(location), 'ikoyi')
  for (const time of [
    '02:00 PM',
    '2:00 pm',
    '14:00',
    '14:00:00',
    '02:00:00 PM',
  ])
    assert.equal(slots.normalizeConsultationTime(time), '14:00')
  for (const time of ['25:00', '00:00 PM', '12:99', 'not a time'])
    assert.equal(slots.normalizeConsultationTime(time), null)
  assert.equal(slots.normalizeConsultationTime('12:00 AM'), '00:00')
  assert.equal(slots.normalizeConsultationTime('12:00 PM'), '12:00')
})

test('server validates branch, real dates, hourly windows and Lagos past times', () => {
  const booking = loadBooking({})
  const now = new Date('2030-01-02T09:00:00Z') // 10am Lagos, Wednesday
  for (const [branch, date, time] of [
    ['vi', '2030-01-02', '10:00'],
    ['vi', '2030-01-02', '14:30'],
    ['vi', '2030-01-02', '19:00'],
    ['other', '2030-01-02', '11:00'],
    ['vi', '2030-01-01', '11:00'],
    ['vi', '2030-02-30', '11:00'],
    ['vi', '2030-01-03', '24:00'],
  ]) {
    assert.throws(
      () => booking.validateConsultationSlot(branch, date, time, now),
      { status: 400 },
    )
  }
  assert.equal(
    booking.validateConsultationSlot(
      'Victoria Island',
      '2030-01-02',
      '11:00 AM',
      now,
    ).time,
    '11:00',
  )
  assert.equal(
    booking.validateConsultationSlot('ikoyi', '2030-01-04', '09:00 PM', now)
      .time,
    '21:00',
  )
})

test('slot claim is a real serializable transaction and retries serialization failures', async () => {
  const calls: any[] = []
  let attempts = 0
  const booking = loadBooking({
    query: (text: string, params: unknown[]) => ({ text, params }),
    transaction: async (queries: any[], options: any) => {
      calls.push({ queries, options })
      if (++attempts === 1)
        throw Object.assign(new Error('retry'), { code: '40001' })
      return [[{ id: 'fixture' }]]
    },
  })
  await booking.createConsultation({
    id: 'fixture',
    location: 'Victoria Island',
    appointment_date: '2030-01-02',
    appointment_time: '02:00 PM',
  })
  assert.equal(attempts, 2)
  assert.equal(calls[0].options.isolationLevel, 'Serializable')
  assert.match(calls[0].queries[0].text, /WHERE NOT EXISTS/)
  assert.ok(calls[0].queries[0].params.includes('vi'))
  assert.ok(calls[0].queries[0].params.includes('14:00'))
})

test('conflict and missing database fail closed; unique conflicts become 409', async () => {
  const row = {
    id: 'fixture',
    location: 'vi',
    appointment_date: '2030-01-02',
    appointment_time: '14:00',
  }
  await assert.rejects(
    loadBooking({}, false).createConsultation(row),
    /not configured/,
  )
  await assert.rejects(
    loadBooking({
      query: () => ({}),
      transaction: async () => [[]],
    }).createConsultation(row),
    { status: 409 },
  )
  await assert.rejects(
    loadBooking({
      query: () => ({}),
      transaction: async () => {
        throw Object.assign(new Error('unique'), { code: '23505' })
      },
    }).createConsultation(row),
    { status: 409 },
  )
})

test('availability exposes only normalised times and uses cancelled-only release policy', async () => {
  let statement = ''
  const booking = loadBooking({
    query: async (text: string) => {
      statement = text
      return [{ appointment_time: '02:00 PM' }, { appointment_time: '14:00' }]
    },
  })
  const taken = await booking.takenConsultationTimes('vi', '2030-01-02')
  assert.equal(JSON.stringify(taken), '["14:00"]')
  assert.match(statement, /status IS DISTINCT FROM 'cancelled'/)
  assert.match(statement, /^SELECT appointment_time FROM/)
})
