import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/route-module'

function harness(outcome: boolean | Error, free = false) {
  const cancelled: unknown[] = []
  const payments: unknown[] = []
  const confirmed: unknown[] = []
  const references: unknown[] = []
  const route = load('app/api/bookings/initiate/route.ts', {
    'next/server': { NextResponse: { json: (body: unknown, init?: { status: number }) => ({ body, status: init?.status ?? 200 }) } },
    '@/lib/auth': { getCurrentUser: async () => ({ id: 'u1' }) },
    // Keep this harness runnable on the pre-fix route, which queried SQL
    // directly instead of delegating the atomic mutation to lib/booking.
    '@/lib/db': { sql: async () => [] },
    '@/lib/booking': {
      createPendingBooking: async () => ({ bookingId: 'b1', bookingReference: 'DS-b1', totalKobo: free ? 0 : 8000 }),
      payBookingWithWallet: async (args: unknown) => {
        payments.push(args)
        if (outcome instanceof Error) throw outcome
        return outcome
      },
      cancelBooking: async (args: unknown) => { cancelled.push(args) },
      setBookingPaymentReference: async (...args: unknown[]) => { references.push(args) },
      confirmBookingPayment: async (args: unknown) => { confirmed.push(args) },
    },
    '@/lib/paystack': {},
    '@/lib/feature-flags': { isFeatureEnabled: async () => true },
    '@/lib/vouchers': {},
  })
  const post = () => route.POST({ json: async () => ({
    locationId: 'vi', appointmentDate: '2030-01-01', appointmentTime: '14:00',
    services: [{ categoryId: 'x', treatmentId: 'y' }], customerName: 'Test',
    customerEmail: 'test@example.invalid', customerPhone: '0', paymentMethod: 'wallet',
  }) })
  return { post, cancelled, payments, confirmed, references }
}

test('wallet checkout delegates debit, ledger and confirmation to one atomic mutation', async () => {
  const h = harness(true)
  assert.equal((await h.post()).status, 200)
  assert.equal(JSON.stringify(h.payments), JSON.stringify([{ bookingId: 'b1', userId: 'u1', paymentReference: 'WAL_BK_b1' }]))
  assert.equal(h.cancelled.length + h.confirmed.length + h.references.length, 0)
})

test('a known unpaid wallet result releases the pending booking', async () => {
  const h = harness(false)
  assert.equal((await h.post()).status, 400)
  assert.equal(h.cancelled.length, 1)
  assert.equal((h.cancelled[0] as { onlyIfUnpaid: boolean }).onlyIfUnpaid, true)
  assert.equal(h.confirmed.length + h.references.length, 0)
})

test('an ambiguous payment error only attempts cleanup guarded against a paid booking', async () => {
  const h = harness(new Error('response lost after commit'))
  assert.equal((await h.post()).status, 503)
  assert.equal(h.cancelled.length, 1)
  assert.equal((h.cancelled[0] as { onlyIfUnpaid: boolean }).onlyIfUnpaid, true)
  assert.equal(h.confirmed.length + h.references.length, 0)
})

test('a fully discounted booking still uses the free confirmation path without a debit', async () => {
  const h = harness(true, true)
  assert.equal((await h.post()).status, 200)
  assert.equal(h.payments.length + h.cancelled.length, 0)
  assert.equal(h.confirmed.length, 1)
  assert.equal(h.references.length, 1)
})
