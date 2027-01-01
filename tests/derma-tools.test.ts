import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import * as zod from 'zod'
import { load } from './helpers/route-module'
import * as actionCard from '../lib/derma-action-card'
import * as confirmAction from '../lib/derma-confirm-action'
import * as preferences from '../lib/customer-preferences'
import * as consultation from '../lib/consultation-mode'
import * as consultationSlots from '../lib/consultation-slots'
import * as prompt from '../lib/derma-prompt'
import * as branchCoordinates from '../lib/branch-coordinates'
import * as notice from '../lib/visit-notice'

/** Runs the real /api/chat route with its outside world replaced, and hands back the tools it gives the model. */
async function dermaTools({
  signedIn = true,
  moveResult = true,
  rows = (_query: string, _values: unknown[]): unknown[] => [],
  booking = null as Record<string, unknown> | null,
} = {}) {
  let tools: Record<string, any> = {}
  const calls = { queries: [] as Array<{ text: string; values: unknown[] }>, cancelled: [] as any[], funded: [] as any[], mails: [] as any[], alerts: [] as any[], moves: [] as any[], reminders: [] as any[] }
  const sql = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('?').replace(/\s+/g, ' ')
    calls.queries.push({ text, values })
    if (/FROM sessions/.test(text)) return [{ id: 'u1', user_id: 'u1', email: 'ada@example.com', first_name: 'Ada', last_name: 'Obi' }]
    return rows(text, values)
  }
  const { POST } = load('app/api/chat/route.ts', {
    '@/lib/branch-coordinates': branchCoordinates,
    ai: {
      tool: (definition: unknown) => definition,
      stepCountIs: () => undefined,
      streamText: (options: any) => { tools = options.tools; return { toUIMessageStreamResponse: () => 'stream' } },
    },
    zod,
    crypto,
    'next/server': { NextRequest: Request, NextResponse: { json: (body: unknown) => body } },
    'next/headers': {
      cookies: async () => ({ get: () => (signedIn ? { value: 's1' } : undefined) }),
      headers: async () => new Headers(),
    },
    '@/lib/consultation-booking': load('lib/consultation-booking.ts', {
      './db': { isDatabaseConfigured: () => true, sql: {
        query: (text: string, values: unknown[]) => { calls.queries.push({ text, values }); return { text, values } },
        transaction: async () => [[{ id: 'fixture' }]],
      } },
      './consultation-mode': consultation, './consultation-slots': consultationSlots,
    }),
    '@/lib/db': { sql },
    '@/lib/booking-mutations': { moveBooking: async (...args: any[]) => { calls.moves.push(args); return moveResult } },
    '@/lib/admin-alerts': { notifyAdminAlert: async (alert: any) => { calls.alerts.push(alert) } },
    '@/lib/email': {
      sendPasswordResetEmail: async (to: string) => { calls.mails.push(to); return true },
      sendTicketConfirmation: async () => true, sendSignupOtpEmail: async () => true, sendConsultationConfirmation: async () => true,
    },
    '@/lib/signup-otp': {}, '@/lib/vector': {}, '@/lib/live-chat': {}, '@/lib/membership-plans': {},
    '@/lib/chat-memberships': {}, '@/lib/derma-knowledge': {}, '@/lib/services-catalog-db': {}, '@/lib/consultation-ai': { generateConsultationAnalysis: async () => null },
    '@/lib/notifications': { getUserNotifications: async () => [], notifyUser: async () => {} },
    '@/lib/redis': { invalidateUserMe: async () => {}, rateLimit: async () => ({ ok: true }) },
    '@/lib/profile-history': { logProfileChanges: async () => {} },
    '@/lib/consultation-mode': consultation,
    '@/lib/visit-notice': notice,
    '@/lib/derma-action-card': actionCard,
    '@/lib/derma-confirm-action': confirmAction,
    '@/lib/derma-prompt': prompt,
    '@/lib/customer-preferences': preferences,
    '@/lib/email-url': { resolveEmailOrigin: () => 'https://dermaspaceng.com' },
    '@/lib/ai-chain': {
      getChatModelChain: () => [], pickFirstHealthyChatProvider: async () => ({ pick: { name: 'test', model: {} }, healthy: true }),
      rescueChatReply: async () => null, markChatProviderUnhealthy() {},
    },
    '@/lib/derma-live-context': { buildLiveWebsiteKnowledgePrompt: async () => '' },
    '@/lib/reminders': { cancelBookingReminder: async (...args: any[]) => { calls.reminders.push(['cancel', ...args]) }, scheduleBookingReminder: async (...args: any[]) => { calls.reminders.push(['schedule', ...args]) }, scheduleConsultationReminder: async () => {} },
    '@/lib/booking': { getBookingByReference: async () => booking, getAvailableSlots: async () => ({ slots: ['14:30'], error: null }), listLocations: async () => [] },
    '@/lib/booking-changes': {
      cancelVisitForCustomer: async (args: any) => {
        calls.cancelled.push(args)
        return { ok: true, refundKobo: 4500000, paymentMethod: 'wallet', bookingReference: 'DS-AB12CD34' }
      },
    },
    '@/app/api/wallet/fund/route': {
      POST: async (request: Request) => {
        calls.funded.push(await request.json())
        return Response.json({ authorization_url: 'https://checkout.paystack.com/test' })
      },
    },
    '@/lib/feature-flags': { isFeatureEnabled: async () => true },
  }, {
    process, Headers,
    fetch: () => { throw new Error('Derma AI must not call our own site over the internet') },
  })
  await POST({ json: async () => ({ messages: [{ role: 'user', content: 'hi' }], accountAccessConsent: signedIn, isLoggedIn: signedIn }) })
  const run = async (name: string, input: unknown) => tools[name].execute(tools[name].inputSchema.parse(input))
  return { tools, calls, run }
}

const inDays = (days: number) => notice.lagosToday(new Date(Date.now() + days * 86_400_000))
const visit = (over: object = {}) => ({
  id: 'b1', booking_reference: 'DS-AB12CD34', status: 'confirmed', location_name: 'Ikoyi',
  appointment_date: inDays(9), appointment_time: '14:30', ...over,
})

test('whatever a tool calls optional may also be sent as null', async () => {
  const { tools } = await dermaTools()
  assert.ok(Object.keys(tools).length > 25)
  for (const [name, definition] of Object.entries(tools)) {
    for (const [field, schema] of Object.entries(definition.inputSchema.shape as Record<string, zod.ZodTypeAny>)) {
      if (schema.isOptional()) assert.ok(schema.safeParse(null).success, `${name}.${field} refuses null`)
    }
  }
})

test('numbers sent as text still count', async () => {
  const { tools } = await dermaTools()
  assert.equal(tools.fundWallet.inputSchema.parse({ amount: '5000' }).amount, 5000)
  assert.equal(tools.getTransactionHistory.inputSchema.parse({ limit: '3' }).limit, 3)
  assert.equal(tools.confirmAction.inputSchema.parse({ action: 'fundWallet', amount: '60000' }).amount, 60000)
})

test('cancelling in the chat goes through the same refund as the booking page', async () => {
  const { calls, run } = await dermaTools({ booking: visit() })
  const result = await run('cancelBooking', { bookingReference: 'ds-ab12cd34' })
  assert.equal(result.success, true)
  assert.equal(calls.cancelled[0].booking.id, 'b1')
  assert.equal(result.refund, '₦45,000 to your wallet')
  assert.match(result.message, /₦45,000 is back in your wallet\./)
  assert.equal(calls.queries.some((q) => /UPDATE bookings/.test(q.text)), false)
})

test('a visit under 12 hours away cannot be cancelled or moved in the chat', async () => {
  const soon = visit({ appointment_date: inDays(0), appointment_time: '00:00' })
  const { calls, run } = await dermaTools({ booking: soon, rows: (q) => (/FROM bookings/.test(q) ? [soon] : []) })
  assert.equal((await run('cancelBooking', { bookingReference: 'DS-AB12CD34' })).message, notice.LATE_CHANGE_MESSAGE)
  assert.equal(
    (await run('rescheduleBooking', { bookingReference: 'DS-AB12CD34', newDate: inDays(5), newTime: '14:30' })).message,
    notice.LATE_CHANGE_MESSAGE,
  )
  assert.equal(calls.cancelled.length, 0)
})

test('a visit is never moved into the past', async () => {
  const { calls, run } = await dermaTools({ rows: (q) => (/FROM bookings/.test(q) ? [visit()] : []) })
  const result = await run('rescheduleBooking', { bookingReference: 'DS-AB12CD34', newDate: inDays(-3), newTime: '14:30' })
  assert.equal(result.success, false)
  assert.equal(calls.queries.some((q) => /UPDATE bookings/.test(q.text)), false)
})

test('a top-up starts without a trip over the internet', async () => {
  const { calls, run } = await dermaTools()
  const result = await run('fundWallet', { amount: 5000 })
  assert.equal(result.paymentLink, 'https://checkout.paystack.com/test')
  assert.deepEqual(calls.funded, [{ amount: 5000 }])
})

test('preferences are saved as text lists, on a row with an id', async () => {
  const { calls, run } = await dermaTools()
  assert.equal((await run('updatePreferences', { concerns: ['acne', 'stretch marks'] })).success, true)
  const saved = calls.queries.find((q) => /INSERT INTO user_preferences/.test(q.text))!
  assert.doesNotMatch(saved.text, /jsonb/)
  assert.match(String(saved.values[0]), /^[0-9a-f-]{36}$/)
  assert.deepEqual(saved.values[3], ['Acne', 'stretch marks'])
})

test('a password reset says the same for a customer and a stranger', async () => {
  const known = await dermaTools({ signedIn: false, rows: (q) => (/FROM users/.test(q) ? [{ id: 'u1', email: 'a@example.com', first_name: 'Ada' }] : []) })
  const stranger = await dermaTools({ signedIn: false })
  const ask = { email: 'a@example.com' }
  assert.deepEqual({ ...(await known.run('sendPasswordResetEmail', ask)) }, { ...(await stranger.run('sendPasswordResetEmail', ask)) })
  assert.deepEqual(known.calls.mails, ['a@example.com'])
  assert.deepEqual(stranger.calls.mails, [])
})

test('visitors keep the open tools and never get the account ones', async () => {
  const { tools } = await dermaTools({ signedIn: false })
  for (const open of ['showLocationsMap', 'getServices', 'sendPasswordResetEmail', 'joinBookingWaitlist']) assert.ok(tools[open], open)
  for (const account of ['getBookings', 'getWalletBalance', 'cancelBooking', 'updateProfile', 'bookConsultation']) assert.equal(tools[account], undefined, account)
})


test('chat support, callback and consultation creations each notify the matching team alert once', async () => {
  const { calls, run } = await dermaTools()
  assert.equal((await run('createSupportTicket', {
    category: 'other', subject: 'Fixture support',
    message: 'This is a synthetic support ticket for the automated test.',
  })).success, true)
  assert.equal(calls.alerts.length, 1)
  assert.equal(calls.alerts[0].category, 'complaintAlerts')
  assert.equal((await run('requestCallback', { reason: 'Fixture callback' })).success, true)
  assert.equal(calls.alerts.length, 2)
  assert.equal(calls.alerts[1].category, 'complaintAlerts')
  // A Wednesday safely in the future satisfies the real consultation calendar.
  assert.equal((await run('bookConsultation', {
    firstName: 'Fixture', lastName: 'Client', email: 'fixture@example.invalid',
    phone: '00000000000', location: 'Ikoyi', appointmentDate: '2030-01-02', appointmentTime: '10:00',
  })).success, true)
  assert.equal(calls.alerts.length, 3)
  assert.equal(calls.alerts[2].category, 'consultationAlerts')
  assert.ok(calls.queries.some(q => /INSERT INTO consultations/.test(q.text)))
})

for (const moveResult of [false, true]) {
  test(`reschedule uses the atomic claim and only moves reminders on success (${moveResult})`, async () => {
    const b = visit({ location_id: 'vi', total_duration: 60 })
    const { calls, run } = await dermaTools({ moveResult, rows: q => /FROM bookings/.test(q) ? [b] : [] })
    const date = inDays(12)
    const result = await run('rescheduleBooking', { bookingReference: 'DS-AB12CD34', newDate: date, newTime: '14:30' })
    assert.equal(result.success, moveResult)
    assert.deepEqual(calls.moves, [['b1', date, '14:30']])
    assert.equal(calls.reminders.length, moveResult ? 2 : 0)
    if (!moveResult) assert.match(result.message, /no longer available/)
  })
}
