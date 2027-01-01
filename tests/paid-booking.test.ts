import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { load } from './helpers/route-module'

const catalog = [{ slug: 'skin', title: 'Skin', treatments: [{ id: 'facial', name: 'Facial', duration: '60 mins', priceFrom: 1000 }] }]
const input = {
  userId: 'customer', locationId: 'vi', appointmentDate: '2030-01-02', appointmentTime: '14:00',
  services: [{ categoryId: 'skin', treatmentId: 'facial' }],
  customerName: 'Ada', customerEmail: 'ADA@example.com', customerPhone: '08000000000', paymentMethod: 'paystack',
}
function harness(errors: string[] = [], configured = true, available = true) {
  const transactions: any[] = []
  const sql: any = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('?')
    if (/FROM booking_locations/.test(text)) return Promise.resolve([{
      id: 'vi', name: 'VI', address: 'VI', is_active: true, open_days: '0,1,2,3,4,5,6', slots_per_window: 2,
    }])
    return { text, values }
  }
  sql.transaction = async (queries: any[], options: any) => {
    transactions.push({ queries, options })
    if (errors.length) throw Object.assign(new Error('database error'), { code: errors.shift() })
    return [available ? [{ id: 'booking' }] : [], []]
  }
  const booking = load('lib/booking.ts', {
    uuid: { v4: randomUUID },
    '@/lib/db': { sql, isDatabaseConfigured: () => configured },
    '@/lib/services-catalog': { SERVICES_CATALOG: catalog },
    '@/lib/services-catalog-db': { getMergedCatalog: async () => catalog },
  })
  return { create: () => booking.createPendingBooking(input), transactions }
}
test('booking and every line item use one real serializable HTTP transaction', async () => {
  const { create, transactions } = harness()
  const result = await create()
  assert.equal(transactions.length, 1)
  assert.equal(transactions[0].options.isolationLevel, 'Serializable')
  assert.equal(transactions[0].queries.length, 2)
  assert.match(transactions[0].queries[0].text, /SELECT count\(\*\) FROM bookings/)
  assert.match(transactions[0].queries[1].text, /WHERE EXISTS/)
  assert.equal(result.totalKobo, 100000)
})
test('serialization failures and deadlocks rebuild the complete transaction', async () => {
  const { create, transactions } = harness(['40001', '40P01'])
  await create()
  assert.equal(transactions.length, 3)
  assert.notEqual(transactions[0].queries[0], transactions[1].queries[0])
  assert.equal(transactions[0].queries[0].values[0], transactions[1].queries[0].values[0])
})
test('retries are bounded and ordinary database failures are not retried', async () => {
  const exhausted = harness(Array(10).fill('40001'))
  await assert.rejects(exhausted.create(), { code: '40001' })
  assert.equal(exhausted.transactions.length, 5)
  const constraint = harness(['23514'])
  await assert.rejects(constraint.create(), { code: '23514' })
  assert.equal(constraint.transactions.length, 1)
})
test('a full slot returns the existing caller-friendly error', async () => {
  await assert.rejects(harness([], true, false).create(), /slot just got booked/)
})
test('unconfigured databases fail closed rather than pretending to save a booking', async () => {
  const { create, transactions } = harness([], false)
  await assert.rejects(create(), /database is not configured/)
  assert.equal(transactions.length, 0)
})
