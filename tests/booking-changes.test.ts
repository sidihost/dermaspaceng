import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/route-module'

const booking = {
  id: 'b1', booking_reference: 'DS-AB12CD34', customer_email: 'ada@example.com', customer_name: 'Ada',
  appointment_date: '2027-01-07', appointment_time: '14:30', location_name: 'Ikoyi',
}

async function cancel(paymentMethod: 'wallet' | 'paystack', { hasWallet = true, alreadyCancelled = false } = {}) {
  const statements: string[] = []
  const mails: any[] = []
  const stoppedReminders: string[] = []
  const { cancelVisitForCustomer } = load('lib/booking-changes.ts', {
    'server-only': {},
    '@/lib/db': {
      sql: async (strings: TemplateStringsArray) => {
        const text = strings.join('?').replace(/\s+/g, ' ')
        statements.push(text)
        return /UPDATE wallets/.test(text) && hasWallet ? [{ id: 'b1' }] : []
      },
    },
    '@/lib/booking': {
      koboToNaira: (kobo: number) => kobo / 100,
      cancelBooking: async () =>
        alreadyCancelled
          ? { ok: false, refundKobo: 0, paymentMethod: null, bookingReference: null }
          : { ok: true, refundKobo: 4500000, paymentMethod, bookingReference: booking.booking_reference },
    },
    '@/lib/reminders': { cancelBookingReminder: async (id: string) => { stoppedReminders.push(id) } },
    '@/lib/auth-onboarding': { getVisibleEmail: (who: { email: string }) => who.email },
    '@/lib/email': { sendBookingCancellation: async (mail: any) => { mails.push(mail) } },
  })
  const result = await cancelVisitForCustomer({ booking, user: { id: 'u1', email: 'ada@example.com' } })
  return { result, statements, mails, stoppedReminders }
}

test('a wallet payment is credited, recorded and flagged in one statement', async () => {
  const { result, statements, mails, stoppedReminders } = await cancel('wallet')
  assert.equal(result.ok, true)
  assert.equal(statements.length, 1)
  assert.match(statements[0], /UPDATE wallets.*INSERT INTO transactions.*UPDATE bookings/)
  assert.equal(mails[0].refundKobo, 4500000)
  assert.deepEqual(stoppedReminders, ['b1'])
})

test('a card payment is left for our team, and the customer is still told', async () => {
  const { result, statements, mails } = await cancel('paystack')
  assert.equal(result.paymentMethod, 'paystack')
  assert.equal(statements.length, 0)
  assert.equal(mails.length, 1)
})

test('a refund that cannot be made is flagged, and no email promises the money', async () => {
  const { result, statements, mails } = await cancel('wallet', { hasWallet: false })
  assert.equal(result.refundFailed, true)
  assert.match(statements[1], /REFUND_FAILED/)
  assert.equal(mails.length, 0)
})

test('a visit someone else just cancelled is not refunded again', async () => {
  const { result, statements, mails } = await cancel('wallet', { alreadyCancelled: true })
  assert.equal(result.ok, false)
  assert.equal(statements.length + mails.length, 0)
})
