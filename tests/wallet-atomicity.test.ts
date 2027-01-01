import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { load } from './helpers/route-module'

// Opt-in only: this must point at a disposable LOCAL PostgreSQL database.
// BOOKING_TEST_DATABASE_URL=postgresql://root@localhost/wallet_test?host=/var/run/postgresql ...
const databaseUrl = process.env.BOOKING_TEST_DATABASE_URL
const enabled = Boolean(databaseUrl)

test('wallet payment and completion are atomic under simultaneous requests', { skip: !enabled, timeout: 30000 }, async (t) => {
  const parsed = new URL(databaseUrl!)
  assert.ok(['localhost', '127.0.0.1', ''].includes(parsed.hostname), 'local disposable database only')
  const { Pool } = await import('pg')
  const schema = `wallet_atomicity_${process.pid}`
  const pool = new Pool({ connectionString: databaseUrl, max: 24, options: `-c search_path=${schema},public -c statement_timeout=10000` })
  await pool.query(`CREATE SCHEMA ${schema}`)
  let losePaymentResponse = false
  let failPaymentBeforeStatement = false
  let gate: { pattern: RegExp; count: number; release: () => void; promise: Promise<void> } | null = null
  function barrier(pattern: RegExp, count: number) {
    let release!: () => void
    const promise = new Promise<void>((resolve) => { release = resolve })
    gate = { pattern, count, release, promise }
  }
  const sql = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.reduce((a, part, i) => a + (i ? `$${i}` : '') + part, '')
    // Neon HTTP calls each run in their own transaction. A standalone BEGIN
    // cannot pin a connection: represent those ineffective calls as no-ops.
    if (/^\s*(BEGIN|COMMIT|ROLLBACK)\s*$/.test(text)) return []
    if (failPaymentBeforeStatement && /WITH payable AS MATERIALIZED/.test(text)) {
      throw new Error('injected connection loss before statement')
    }
    const result = await pool.query(text, values)
    if (losePaymentResponse && /WITH payable AS MATERIALIZED/.test(text)) {
      throw new Error('injected connection loss after commit')
    }
    const g = gate
    if (g?.pattern.test(text)) {
      if (--g.count === 0) { gate = null; g.release() }
      await g.promise
    }
    return result.rows
  }
  const booking = load('lib/booking.ts', {
    '@/lib/db': { sql }, uuid: { v4: () => 'unused' },
    '@/lib/services-catalog': { SERVICES_CATALOG: [] },
    '@/lib/services-catalog-db': {},
    './notifications': { notifyUser: async () => {} },
    './email': { sendBookingReceipt: async () => {} },
    './vouchers': { redeemVoucher: async () => {} },
  })
  let nextBooking = 0
  const route = load('app/api/bookings/initiate/route.ts', {
    'next/server': { NextResponse: { json: (body: any, init?: any) => ({ body, status: init?.status ?? 200 }) } },
    '@/lib/auth': { getCurrentUser: async () => ({ id: 'u1' }) },
    '@/lib/db': { sql },
    '@/lib/booking': {
      ...booking,
      createPendingBooking: async () => {
        const id = `b${++nextBooking}`
        await seed(id)
        return { bookingId: id, bookingReference: `DS-${id}`, totalKobo: 8000 }
      },
    },
    '@/lib/paystack': {},
    '@/lib/feature-flags': { isFeatureEnabled: async () => true },
    '@/lib/vouchers': {},
  })
  async function seed(id = 'b1', status = 'pending', paymentStatus = 'unpaid') {
    await pool.query(`INSERT INTO bookings
      (id,user_id,booking_reference,location_id,location_name,appointment_date,
       appointment_time,total_duration,total_price_kobo,customer_name,
       customer_email,customer_phone,payment_method,status,payment_status)
      VALUES ($1,'u1',$2,'vi','Victoria Island','2030-01-01','14:00',30,8000,
              'Test','test@example.invalid','0','wallet',$3,$4)`, [id, `DS-${id}`, status, paymentStatus])
  }
  async function reset(balance = 100) {
    await pool.query('TRUNCATE transactions, bookings CASCADE')
    await pool.query('UPDATE wallets SET balance=$1, is_active=true, currency=$2', [balance, 'NGN'])
    await pool.query('UPDATE users SET total_spent_kobo=0, bookings_count=0')
    nextBooking = 0
  }
  async function state() {
    return (await pool.query(`SELECT
      (SELECT balance::text FROM wallets) AS balance,
      (SELECT count(*)::int FROM transactions) AS ledger,
      (SELECT count(*)::int FROM bookings WHERE payment_status='paid') AS paid,
      (SELECT total_spent_kobo::text FROM users) AS spent,
      (SELECT bookings_count FROM users) AS visits`)).rows[0]
  }
  const post = () => route.POST({ json: async () => ({
    locationId: 'vi', appointmentDate: '2030-01-01', appointmentTime: '14:00',
    services: [{ categoryId: 'x', treatmentId: 'y' }], customerName: 'Test',
    customerEmail: 'test@example.invalid', customerPhone: '0', paymentMethod: 'wallet',
  }) })
  try {
    await pool.query('CREATE TABLE users (id varchar(36) PRIMARY KEY)')
    const walletSchema = readFileSync('scripts/001-wallet-system.sql', 'utf8')
    await pool.query(walletSchema.slice(walletSchema.indexOf('CREATE TABLE IF NOT EXISTS wallets'), walletSchema.indexOf('-- 3. Abandoned')))
    await pool.query(readFileSync('scripts/300-booking-system-v2.sql', 'utf8'))
    await pool.query('CREATE TABLE vouchers (id uuid PRIMARY KEY)')
    await pool.query(readFileSync('scripts/460-booking-vouchers.sql', 'utf8'))
    await pool.query("INSERT INTO users(id) VALUES ('u1')")
    await pool.query("INSERT INTO wallets(id,user_id,balance) VALUES ('w1','u1',100)")

    await t.test('12 simultaneous checkouts cannot overspend one balance', async () => {
      await reset()
      barrier(/SELECT id, balance FROM wallets/, 12)
      const results = await Promise.all(Array.from({ length: 12 }, post))
      gate = null
      const got = await state()
      console.log('simultaneous checkouts:', JSON.stringify(got))
      assert.equal(results.filter((r) => r.status === 200).length, 1)
      assert.equal(got.balance, '20.00')
      assert.equal(got.ledger, 1)
      assert.equal(got.paid, 1)
    })
    await t.test('12 simultaneous completions roll up one visit only', async () => {
      await reset()
      await seed('b1', 'confirmed', 'paid')
      barrier(/SELECT user_id, total_price_kobo, status/, 12)
      const results = await Promise.all(Array.from({ length: 12 }, () => booking.markBookingCompleted('b1')))
      gate = null
      const got = await state()
      console.log('simultaneous completions:', JSON.stringify(got))
      assert.equal(results.filter(Boolean).length, 1)
      assert.equal(got.spent, '8000')
      assert.equal(got.visits, 1)
    })
    await t.test('ledger failure cannot debit the wallet or confirm the booking', async () => {
      await reset()
      await pool.query("ALTER TABLE transactions ADD CONSTRAINT injected_ledger_failure CHECK (amount < 0)")
      try {
        await post()
        const got = await state()
        console.log('ledger failure:', JSON.stringify(got))
        assert.equal(got.balance, '100.00')
        assert.equal(got.ledger, 0)
        assert.equal(got.paid, 0)
      } finally { await pool.query('ALTER TABLE transactions DROP CONSTRAINT injected_ledger_failure') }
    })
    await t.test('confirmation failure rolls back both debit and ledger', async () => {
      await reset()
      await pool.query("ALTER TABLE bookings ADD CONSTRAINT injected_confirmation_failure CHECK (status <> 'confirmed')")
      try {
        await post()
        const got = await state()
        console.log('confirmation failure:', JSON.stringify(got))
        assert.equal(got.balance, '100.00')
        assert.equal(got.ledger, 0)
        assert.equal(got.paid, 0)
      } finally { await pool.query('ALTER TABLE bookings DROP CONSTRAINT injected_confirmation_failure') }
    })
    await t.test('rollup failure cannot mark a booking completed', async () => {
      await reset()
      await seed('b1', 'confirmed', 'paid')
      await pool.query('ALTER TABLE users ADD CONSTRAINT injected_rollup_failure CHECK (bookings_count = 0)')
      try {
        await assert.rejects(booking.markBookingCompleted('b1'))
        assert.equal((await pool.query("SELECT status FROM bookings WHERE id='b1'")).rows[0].status, 'confirmed')
      } finally { await pool.query('ALTER TABLE users DROP CONSTRAINT injected_rollup_failure') }
    })
    await t.test('same booking retries, other owners and ineligible bookings do not debit', async () => {
      assert.equal(typeof booking.payBookingWithWallet, 'function')
      await reset(1000)
      await seed()
      const args = { bookingId: 'b1', userId: 'u1', paymentReference: 'wallet-b1' }
      assert.equal(await booking.payBookingWithWallet({ ...args, userId: 'not-owner' }), false)
      const results = await Promise.all(Array.from({ length: 12 }, () => booking.payBookingWithWallet(args)))
      assert.equal(results.filter(Boolean).length, 1)
      assert.equal((await state()).balance, '920.00')
      assert.equal((await state()).ledger, 1)
      for (const status of ['cancelled', 'no_show', 'completed']) {
        await reset()
        await seed('b1', status)
        assert.equal(await booking.payBookingWithWallet(args), false)
        assert.equal(await booking.markBookingCompleted('b1'), false)
        assert.equal((await state()).balance, '100.00')
      }
    })
    await t.test('missing, inactive, wrong-currency and insufficient wallets are not charged', async () => {
      for (const setup of ["balance=79.99", "balance=0", "is_active=false", "currency='USD'"]) {
        await reset()
        await seed()
        await pool.query(`UPDATE wallets SET ${setup}`)
        assert.equal(await booking.payBookingWithWallet({ bookingId: 'b1', userId: 'u1', paymentReference: 'wallet-b1' }), false)
        assert.equal((await state()).ledger, 0)
        assert.equal((await state()).paid, 0)
      }
      await reset()
      await seed()
      await pool.query("DELETE FROM wallets WHERE id='w1'")
      assert.equal(await booking.payBookingWithWallet({ bookingId: 'b1', userId: 'u1', paymentReference: 'wallet-b1' }), false)
      await pool.query("INSERT INTO wallets(id,user_id,balance) VALUES ('w1','u1',100)")
    })
    await t.test('exact kobo conversion, insufficient-by-one-kobo and zero amounts', async () => {
      await reset(80.01)
      await seed()
      await pool.query("UPDATE bookings SET total_price_kobo=8001 WHERE id='b1'")
      assert.equal(await booking.payBookingWithWallet({ bookingId: 'b1', userId: 'u1', paymentReference: 'wallet-b1' }), true)
      assert.equal((await state()).balance, '0.00')
      assert.equal((await pool.query('SELECT amount::text FROM transactions')).rows[0].amount, '80.01')
      await reset(80)
      await seed()
      await pool.query("UPDATE bookings SET total_price_kobo=8001 WHERE id='b1'")
      assert.equal(await booking.payBookingWithWallet({ bookingId: 'b1', userId: 'u1', paymentReference: 'wallet-b1' }), false)
      await pool.query("UPDATE bookings SET total_price_kobo=0 WHERE id='b1'")
      assert.equal(await booking.payBookingWithWallet({ bookingId: 'b1', userId: 'u1', paymentReference: 'wallet-b1' }), false)
      assert.equal((await state()).balance, '80.00')
    })
    await t.test('duplicate ledger reference rolls back a second booking debit', async () => {
      await reset(1000)
      await seed()
      await booking.payBookingWithWallet({ bookingId: 'b1', userId: 'u1', paymentReference: 'same-ref' })
      await seed('b2')
      await assert.rejects(booking.payBookingWithWallet({ bookingId: 'b2', userId: 'u1', paymentReference: 'same-ref' }))
      assert.equal((await state()).balance, '920.00')
      assert.equal((await state()).ledger, 1)
      assert.equal((await state()).paid, 1)
    })
    await t.test('a lost response after commit never cancels the paid booking', async () => {
      await reset()
      losePaymentResponse = true
      try {
        assert.equal((await post()).status, 503)
        assert.equal((await state()).balance, '20.00')
        assert.equal((await state()).ledger, 1)
        assert.equal((await state()).paid, 1)
        assert.equal((await pool.query("SELECT status FROM bookings WHERE id='b1'")).rows[0].status, 'confirmed')
      } finally { losePaymentResponse = false }
    })
    await t.test('an error before payment releases the unpaid hold without a debit', async () => {
      await reset()
      failPaymentBeforeStatement = true
      try {
        assert.equal((await post()).status, 503)
        assert.equal((await state()).balance, '100.00')
        assert.equal((await state()).ledger, 0)
        assert.equal((await state()).paid, 0)
        assert.equal((await pool.query("SELECT status FROM bookings WHERE id='b1'")).rows[0].status, 'cancelled')
      } finally { failPaymentBeforeStatement = false }
    })
    await t.test('unpaid completion does not inflate lifetime spend', async () => {
      await reset()
      await seed()
      assert.equal(await booking.markBookingCompleted('b1'), true)
      assert.equal(await booking.markBookingCompleted('b1'), false)
      assert.equal((await state()).spent, '0')
      assert.equal((await state()).visits, 0)
    })
    await t.test('automatic cleanup releases only pending unpaid bookings', async () => {
      await reset()
      await seed()
      assert.equal((await booking.cancelBooking({ bookingId: 'b1', onlyIfUnpaid: true })).ok, true)
      await reset()
      await seed('b1', 'confirmed', 'paid')
      assert.equal((await booking.cancelBooking({ bookingId: 'b1', onlyIfUnpaid: true })).ok, false)
      assert.equal((await pool.query("SELECT status FROM bookings WHERE id='b1'")).rows[0].status, 'confirmed')
    })
  } finally {
    await pool.query(`DROP SCHEMA ${schema} CASCADE`)
    await pool.end()
  }
})
