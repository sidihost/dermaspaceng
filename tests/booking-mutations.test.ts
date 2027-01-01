import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/route-module'

function harness(errors: string[] = [], found = true) {
  const transactions: any[] = []
  const sql: any = (strings: TemplateStringsArray, ...values: unknown[]) => ({ text: strings.join('?'), values })
  sql.transaction = async (queries: any[], options: any) => {
    transactions.push({ queries, options })
    if (errors.length) throw Object.assign(new Error('db error'), { code: errors.shift() })
    return [found ? [{ id: 'fixture' }] : []]
  }
  return { mutations: load('lib/booking-mutations.ts', { '@/lib/db': { sql } }), transactions }
}
for (const method of ['moveBooking', 'setBookingStatus']) {
  const call = (m: any) => method === 'moveBooking' ? m.moveBooking('booking', '2030-01-02', '14:00') : m.setBookingStatus('booking', 'confirmed')
  test(`${method}: one serializable transaction, capacity predicate and bound values`, async () => {
    const { mutations, transactions } = harness()
    assert.equal(await call(mutations), true)
    assert.equal(transactions.length, 1)
    assert.equal(transactions[0].options.isolationLevel, 'Serializable')
    assert.equal(transactions[0].queries.length, 1)
    assert.match(transactions[0].queries[0].text, /SELECT count\(\*\) FROM bookings occupied/)
    assert.ok(transactions[0].queries[0].values.includes('booking'))
  })
  test(`${method}: retries rebuild queries and are bounded; constraint errors are not retried`, async () => {
    const transient = harness(['40001', '40P01'])
    assert.equal(await call(transient.mutations), true)
    assert.equal(transient.transactions.length, 3)
    assert.notEqual(transient.transactions[0].queries[0], transient.transactions[1].queries[0])
    const exhausted = harness(Array(9).fill('40001'))
    await assert.rejects(call(exhausted.mutations), { code: '40001' })
    assert.equal(exhausted.transactions.length, 5)
    const permanent = harness(['23514'])
    await assert.rejects(call(permanent.mutations), { code: '23514' })
    assert.equal(permanent.transactions.length, 1)
  })
  test(`${method}: no update returns false so callers cannot send success/reminders`, async () => {
    assert.equal(await call(harness([], false).mutations), false)
  })
}

test('front desk refuses unsupported lifecycle values instead of writing them to the database', async () => {
  let writes = 0
  const route = load('app/api/staff/front-desk/route.ts', {
    'next/server': { NextResponse: { json: (body: unknown, init?: any) => ({ body, status: init?.status || 200 }) } },
    '@/lib/db': { sql: async () => { writes++; return [] } },
    '@/lib/admin-avatars': {},
    '@/lib/auth': { requireAdminOrStaff: async () => ({ id: 'staff' }) },
    '@/lib/booking-mutations': { setBookingStatus: async () => { writes++; return true } },
  })
  for (const status of ['checked_in', 'in_progress']) {
    const response = await route.PATCH({ json: async () => ({ bookingId: 'fixture', status }) })
    assert.equal(response.status, 400)
  }
  assert.equal(writes, 0)
})

test('front desk capacity conflict returns 409 before payment changes or audit success', async () => {
  let writes = 0
  const route = load('app/api/staff/front-desk/route.ts', {
    'next/server': { NextResponse: { json: (body: unknown, init?: any) => ({ body, status: init?.status || 200 }) } },
    '@/lib/db': { sql: async () => { writes++; return [] } },
    '@/lib/admin-avatars': {},
    '@/lib/auth': { requireAdminOrStaff: async () => ({ id: 'staff' }) },
    '@/lib/booking-mutations': { setBookingStatus: async () => false },
  })
  const response = await route.PATCH({ json: async () => ({ bookingId: 'fixture', status: 'confirmed', payment_status: 'paid' }) })
  assert.equal(response.status, 409)
  assert.equal(writes, 0)
})

test('staff restore capacity conflict is returned before user notifications', async () => {
  let notifications = 0
  const route = load('app/api/staff/appointments/[id]/route.ts', {
    'next/server': { NextResponse: { json: (body: unknown, init?: any) => ({ body, status: init?.status || 200 }) } },
    '@/lib/db': { sql: async (s: TemplateStringsArray) => /FROM bookings b/.test(s.join('')) ? [{ id: 'booking', user_id: 'customer', me_role: 'admin' }] : [] },
    '@/lib/auth': { requireAdminOrStaff: async () => ({ id: 'staff' }) },
    '@/lib/notifications': { notifyUser: async () => { notifications++ } },
    '@/lib/email': {}, '@/lib/receipt-access': { resolveStaffBookingAccessRole: () => 'admin' }, '@/lib/admin-avatars': { resolveAdminAvatar: () => null },
    '@/lib/booking-mutations': { setBookingStatus: async () => false },
  })
  const response = await route.PATCH({ json: async () => ({ action: 'set_status', status: 'confirmed' }) }, { params: Promise.resolve({ id: 'booking' }) })
  assert.equal(response.status, 409)
  assert.equal(notifications, 0)
})

test('completion losing a cancellation race does not resurrect or roll up spend', async () => {
  const queries: string[] = []
  const booking = load('lib/booking.ts', {
    uuid: {}, '@/lib/services-catalog': {}, '@/lib/services-catalog-db': {},
    '@/lib/db': { sql: async (s: TemplateStringsArray) => {
      const text = s.join('?'); queries.push(text)
      if (/SELECT user_id, total_price_kobo/.test(text)) return [{ user_id: 'customer', total_price_kobo: 100, status: 'confirmed', payment_status: 'paid' }]
      return [] // The guarded update lost to cancellation.
    } },
  })
  assert.equal(await booking.markBookingCompleted('fixture'), false)
  assert.match(queries.find(q => /UPDATE bookings/.test(q))!, /status IN \('pending', 'confirmed'\)/)
  assert.ok(!queries.some(q => /UPDATE users/.test(q)))
})
