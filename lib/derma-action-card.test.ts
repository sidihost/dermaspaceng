import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildActionCard,
  cardStateInThread,
  CONFIRMABLE_ACTIONS,
  DERMA_ACTIONS,
  dropSupersededFailures,
  readableTime,
  readableVisit,
  refundWords,
  stripCardNotes,
  withCardNotes,
  type ActionToolResult,
} from './derma-action-card'
import { prepareConfirmation, type ConfirmActionInput, type ConfirmDeps } from './derma-confirm-action'
import { detectHumanHandoffIntent, formatThreadMessagesForAiApi } from './support-and-chat'

const REF = 'DS-AB12CD34'
const booking = {
  reference: REF, status: 'confirmed', service: 'Aqua Glow Facial', location: 'Ikoyi', locationId: 'ikoyi',
  date: '2027-01-08', time: '10:00', duration: 60, priceKobo: 4500000,
}
const deps = (over: Partial<ConfirmDeps> = {}): ConfirmDeps => ({
  isBlocked: () => false,
  getUserId: async () => 'u1',
  getBooking: async () => booking,
  getBalance: async () => 12500,
  getOpenTimes: async () => ({ slots: ['11:00', '14:30'], error: null }),
  isWalletOn: async () => true,
  now: () => new Date('2026-12-29T09:00:00Z'),
  ...over,
})
const SAMPLE: Record<(typeof CONFIRMABLE_ACTIONS)[number], Partial<ConfirmActionInput>> = {
  cancelBooking: { bookingReference: REF.toLowerCase() },
  rescheduleBooking: { bookingReference: REF, newDate: '2027-01-09', newTime: '2:30 PM' },
  fundWallet: { amount: 75000 },
  bookConsultation: {
    firstName: 'Ada', lastName: 'Nwosu', email: 'ada@example.com', phone: '0803', location: 'Ikoyi',
    appointmentDate: '2027-01-09', appointmentTime: '11:00',
  },
  createSupportTicket: { category: 'payment', subject: 'Top-up missing', message: 'My top-up has not arrived yet.' },
  updateProfile: { phone: '0809' },
  updatePreferences: { skinType: 'Dry' },
  forgetMemory: { fact: 'Prefers Ikoyi' },
}
const confirm = async (action: keyof typeof SAMPLE, over?: Partial<ConfirmDeps>): Promise<ActionToolResult> => ({
  toolName: 'confirmAction',
  result: await prepareConfirmation({ action, ...SAMPLE[action] } as ConfirmActionInput, deps(over)),
})

test('every confirmable action asks on a card, with a preview, a yes and a no', async () => {
  for (const action of CONFIRMABLE_ACTIONS) {
    const card = buildActionCard(await confirm(action))
    assert.ok(card, action)
    assert.equal(card.state, 'pending', action)
    assert.ok(card.preview || card.rows.length, `${action} shows what will happen`)
    assert.ok(card.decline, `${action} can be turned down`)
    assert.equal(card.primary?.kind, 'send', action)
    const prompt = card.primary?.kind === 'send' ? card.primary.prompt : ''
    assert.match(prompt, /^Yes,/)
    assert.equal(detectHumanHandoffIntent(prompt), false, `${action}: yes must not call a human`)
  }
})

test('every action has working, done, failed and turned-down words', () => {
  for (const toolName of DERMA_ACTIONS) {
    for (const state of ['working', 'done', 'cancelled'] as const) {
      assert.ok(buildActionCard({ toolName, result: { success: true } }, { state })?.title, `${toolName} ${state}`)
    }
    const failed = buildActionCard({ toolName, result: { success: false, message: 'Nope.' } })
    assert.equal(failed?.state, 'failed')
    assert.equal(failed?.subtitle, 'Nope.')
    // Only signing out is safe to repeat from the card itself.
    assert.equal(failed?.primary?.kind, toolName === 'logoutUser' ? 'logout' : undefined)
  }
})

test('a failure never spells out a page address', () => {
  const message = 'No booking found with reference DS-1. Check /dashboard for your bookings.'
  const card = buildActionCard({ toolName: 'cancelBooking', result: { success: false, message } })!
  assert.equal(card.subtitle, 'No booking found with reference DS-1.')
  assert.deepEqual(card.links, [{ kind: 'link', label: 'See my bookings', href: '/dashboard/bookings' }])
})

test('read-only results and missing details never become an action card', async () => {
  assert.equal(buildActionCard({ toolName: 'getWalletBalance', result: { success: true } }), null)
  const result = await prepareConfirmation({ action: 'fundWallet' }, deps())
  assert.equal(buildActionCard({ toolName: 'confirmAction', result }), null)
})

test('cancel card names the exact visit and says yes with its reference', async () => {
  const card = buildActionCard(await confirm('cancelBooking'))!
  assert.deepEqual(card.preview, {
    type: 'visit', visit: { date: '2027-01-08', time: '10:00' }, service: 'Aqua Glow Facial', place: 'Ikoyi', struck: false,
  })
  assert.deepEqual(card.rows, [{ label: 'Booking', value: REF }, { label: 'Price', value: '₦45,000' }])
  assert.deepEqual(card.primary, { kind: 'send', label: 'Yes, cancel it', prompt: `Yes, cancel booking ${REF}.` })
})

test('a finished card keeps the treatment name from earlier in the chat', async () => {
  const asked = await confirm('rescheduleBooking')
  const yes = buildActionCard(asked)!.primary
  assert.equal(yes?.kind === 'send' && yes.prompt, `Yes, move booking ${REF} to Saturday, 9 January 2027 at 2:30 PM.`)
  const card = buildActionCard(
    {
      toolName: 'rescheduleBooking',
      input: { bookingReference: REF, newDate: '2027-01-09', newTime: '14:30' },
      result: { success: true, reference: REF, newDate: '2027-01-09', newTime: '14:30', booking: { location: 'Ikoyi', previousDate: '2027-01-08', previousTime: '10:00' } },
    },
    { history: [asked] },
  )!
  assert.deepEqual(card.preview, {
    type: 'move', from: { date: '2027-01-08', time: '10:00' }, to: { date: '2027-01-09', time: '14:30' }, service: 'Aqua Glow Facial', place: 'Ikoyi',
  })
  assert.equal(card.subtitle, 'See you on Saturday, 9 January at 2:30 PM.')
})

test('wallet card shows the balance before and after, then a real pay link', async () => {
  assert.deepEqual(buildActionCard(await confirm('fundWallet'))!.preview, {
    type: 'money', amount: '₦75,000', before: '₦12,500', after: '₦87,500',
  })
  const ready: ActionToolResult = { toolName: 'fundWallet', result: { success: true, amount: '₦75,000', paymentLink: 'https://checkout.paystack.com/x' } }
  const card = buildActionCard(ready)!
  assert.deepEqual(card.primary, { kind: 'external', label: 'Pay ₦75,000 now', href: 'https://checkout.paystack.com/x' })
  assert.equal(buildActionCard({ ...ready, result: { ...ready.result, paymentLink: 'javascript:alert(1)' } })!.primary, undefined)
})

test('a taken time offers the open ones', async () => {
  const card = buildActionCard(await confirm('rescheduleBooking', { getOpenTimes: async () => ({ slots: ['11:00', '16:00'], error: null }) }))!
  assert.equal(card.state, 'failed')
  assert.deepEqual(card.choices[0], { label: '11:00 AM', prompt: `Move booking ${REF} to Saturday, 9 January 2027 at 11:00 AM.` })
})

test('confirmAction respects switches, sign-in, ownership and finished visits', async () => {
  const fails = async (action: keyof typeof SAMPLE, over: Partial<ConfirmDeps>) =>
    assert.equal((await confirm(action, over)).result.success, false)
  await fails('cancelBooking', { isBlocked: (a) => a === 'cancelBooking' })
  await fails('cancelBooking', { getUserId: async () => null })
  await fails('cancelBooking', { getBooking: async () => null })
  await fails('cancelBooking', { getBooking: async () => ({ ...booking, status: 'completed' }) })
  await fails('fundWallet', { isWalletOn: async () => false })
  assert.equal((await confirm('bookConsultation', { getUserId: async () => null })).result.success, true)
})

test('a cancel card says where the money goes before the customer says yes', async () => {
  const refund = async (paymentStatus: string, paymentMethod: string) => {
    const card = buildActionCard(await confirm('cancelBooking', { getBooking: async () => ({ ...booking, paymentStatus, paymentMethod }) }))!
    return card.rows.find((r) => r.label === 'Refund')?.value
  }
  assert.equal(await refund('paid', 'wallet'), '₦45,000 to your wallet')
  assert.equal(await refund('paid', 'paystack'), '₦45,000 to your original payment method')
  assert.equal(await refund('unpaid', 'paystack'), undefined)

  const done = buildActionCard({ toolName: 'cancelBooking', result: { success: true, reference: REF, ...refundWords({ kobo: 4500000, method: 'wallet' }) } })!
  assert.equal(done.subtitle, '₦45,000 is back in your wallet. We also stopped its reminder.')
})

test('confirmAction never asks about something the next step would refuse', async () => {
  const says = async (action: keyof typeof SAMPLE, over: Partial<ConfirmDeps>) => String((await confirm(action, over)).result.message)
  const lateVisit = { now: () => new Date('2027-01-08T05:00:00Z') } // 6:00 AM in Lagos, visit at 10:00
  assert.match(await says('cancelBooking', lateVisit), /close 12 hours before/)
  assert.match(await says('rescheduleBooking', lateVisit), /close 12 hours before/)
  assert.match(await says('rescheduleBooking', { getBooking: async () => ({ ...booking, date: '2027-01-20' }), now: () => new Date('2027-01-12T09:00:00Z') }), /already passed/)
  assert.match(await says('bookConsultation', { now: () => new Date('2027-01-12T09:00:00Z') }), /already passed/)
})

test('a visitor without an account is told what to do, not that a setting is off', async () => {
  const visitor = { isBlocked: () => true, getUserId: async () => null }
  const consultation = buildActionCard(await confirm('bookConsultation', visitor))!
  assert.deepEqual(consultation.links, [{ kind: 'link', label: 'Open consultation page', href: '/consultation' }])
  assert.deepEqual(buildActionCard(await confirm('updateProfile', visitor))!.links, [{ kind: 'link', label: 'Sign in', href: '/signin' }])
  assert.match(String((await confirm('updateProfile', { isBlocked: () => true })).result.message), /switched off/)
})

test('an undelivered email is not called done', () => {
  assert.equal(buildActionCard({ toolName: 'sendPasswordResetEmail', result: { success: true, sent: false } })!.state, 'failed')
})

test('a card moves from asking to working to answered, and old ones stop acting', async () => {
  const tr = await confirm('cancelBooking')
  const ask = { role: 'assistant', content: 'Check this.', toolResults: [tr] }
  const said = { ...ask, toolResults: [{ ...tr, decision: 'confirmed' as const }] }
  const user = { role: 'user', content: 'Yes' }
  const done = { role: 'assistant', content: 'Done', toolResults: [{ toolName: 'cancelBooking', result: { success: true } }] }
  assert.equal(cardStateInThread([ask], 0, 0, false), undefined)
  assert.equal(cardStateInThread([said, user], 0, 0, true), 'working')
  assert.equal(cardStateInThread([ask, user], 0, 0, true), undefined)
  assert.equal(cardStateInThread([said, user, done], 0, 0, false), 'answered')
  assert.equal(cardStateInThread([ask, user, done], 0, 0, false), 'answered')
  assert.equal(cardStateInThread([ask, user, { role: 'assistant', content: 'Sure' }], 0, 0, false), 'expired')
  assert.equal(cardStateInThread([said, user, { role: 'assistant', content: 'x', isError: true }], 0, 0, false), 'failed')
  assert.equal(buildActionCard(said.toolResults[0], { state: 'failed' })!.title, 'The reply stopped early')
  assert.equal(cardStateInThread([{ ...ask, toolResults: [{ ...tr, decision: 'cancelled' }] }], 0, 0, false), 'cancelled')
})

test('the assistant is told what the card showed and what was tapped, never the customer', async () => {
  const tr = await confirm('createSupportTicket')
  const [out] = formatThreadMessagesForAiApi(
    withCardNotes([{ role: 'assistant' as const, content: 'Shall I submit this ticket?', toolResults: [{ ...tr, decision: 'cancelled' as const }] }]),
  )
  assert.match(out.content, /My top-up has not arrived yet/)
  assert.match(out.content, /The customer said no\. Do not do it\./)
  assert.equal(stripCardNotes(out.content), 'Shall I submit this ticket?')
})

test('a failed try is dropped once the same action is tried again', () => {
  const input = { bookingReference: REF }
  const bad = { toolName: 'rescheduleBooking', input, result: { success: false } }
  const good = { toolName: 'rescheduleBooking', input, result: { success: true } }
  assert.deepEqual(dropSupersededFailures([bad, good]), [good])
  const other = { ...good, input: { bookingReference: 'DS-OTHER' } }
  assert.deepEqual(dropSupersededFailures([bad, other]), [bad, other])
})

test('times read the way people say them', () => {
  assert.equal(readableVisit('2027-01-07', '14:30'), 'Thursday, 7 January at 2:30 PM')
  assert.equal(readableVisit('2027-01-07'), 'Thursday, 7 January')
  assert.equal(readableTime('14:30'), '2:30 PM')
  assert.equal(readableTime('00:05'), '12:05 AM')
  assert.equal(readableTime('10:00 AM'), '10:00 AM')
})
