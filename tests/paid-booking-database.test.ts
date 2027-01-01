/**
 * Opt-in, disposable local PostgreSQL only. Never reads DATABASE_URL.
 * createdb paid_booking_test
 * PAID_BOOKING_TEST_DATABASE_URL=postgresql:///paid_booking_test tsx --test tests/paid-booking-database.test.ts
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import { load } from './helpers/route-module'

const exec = promisify(execFile)
const url = process.env.PAID_BOOKING_TEST_DATABASE_URL
const literal = (v: unknown) => v == null ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`

test('local PostgreSQL: paid appointment capacity and atomic line items', { skip: !url }, async (t) => {
  assert.match(url!, /^postgres(?:ql)?:\/\/(?:\/paid_booking_test|(?:[^@/]+@)?(?:localhost|127\.0\.0\.1)(?::\d+)?\/paid_booking_test)$/)
  const psql = async (text: string) => {
    try {
      const { stdout } = await exec('psql', [url!, '-XqAt', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-c', text])
      return stdout.trim()
    } catch (e: any) {
      throw Object.assign(new Error(e.stderr), { code: String(e.stderr).match(/ERROR:\s+([A-Z0-9]{5})/)?.[1] })
    }
  }
  await psql(`DROP TABLE IF EXISTS booking_services, bookings;
    CREATE TABLE bookings (
      id text PRIMARY KEY, user_id text, booking_reference text, location_id text,
      location_name text, location_address text, appointment_date date, appointment_time varchar(5),
      total_duration integer, subtotal_kobo integer, discount_kobo integer, voucher_id text,
      voucher_code text, total_price_kobo integer CHECK (total_price_kobo >= 0), customer_name text, customer_email text,
      customer_phone text, status text, payment_status text, payment_method text, notes text
    );
    CREATE TABLE booking_services (
      id text PRIMARY KEY, booking_id text REFERENCES bookings(id), category_id text, category_name text,
      treatment_id text, treatment_name text, duration integer, price_kobo integer CHECK (price_kobo >= 0)
    );
    CREATE OR REPLACE FUNCTION paid_booking_delay() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN PERFORM pg_sleep(0.08); RETURN NEW; END $$;
    CREATE TRIGGER paid_booking_delay BEFORE INSERT ON bookings FOR EACH ROW EXECUTE FUNCTION paid_booking_delay();`)

  let capacity = 2
  let rendezvous: (() => void)[] | null = null
  const location = { id: 'vi', name: 'VI', address: 'VI', is_active: true, open_days: '0,1,2,3,4,5,6' }
  const wrap = (text: string) => {
    if (/^\s*(BEGIN|COMMIT|ROLLBACK)\s*$/i.test(text)) return `SELECT '[]';`
    if (/^\s*INSERT/i.test(text) && !/RETURNING/i.test(text)) text += ' RETURNING *'
    return /^\s*SELECT/i.test(text)
      ? `SELECT coalesce(json_agg(r),'[]') FROM (${text}) r;`
      : `WITH r AS (${text}) SELECT coalesce(json_agg(r),'[]') FROM r;`
  }
  const sql: any = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.reduce((s, part, i) => s + (i ? literal(values[i-1]) : '') + part, '')
    return {
      text,
      then: (resolve: any, reject: any) => (async () => {
        if (/FROM booking_locations/i.test(text)) return [{ ...location, id: values[0], slots_per_window: capacity }]
        const rows = JSON.parse(await psql(wrap(text)))
        // Model HTTP's independent requests and make the old count/insert race deterministic.
        if (rendezvous && /SELECT appointment_time, total_duration FROM bookings/.test(text.replace(/\s+/g, ' '))) {
          await new Promise<void>((done) => {
            rendezvous!.push(done)
            if (rendezvous!.length === 2) { const waiting = rendezvous!; rendezvous = null; waiting.forEach(f => f()) }
          })
        }
        return rows
      })().then(resolve, reject),
    }
  }
  sql.transaction = async (queries: any[], options: any) => {
    assert.equal(options.isolationLevel, 'Serializable')
    const output = await psql(`BEGIN ISOLATION LEVEL SERIALIZABLE; ${queries.map(q => wrap(q.text)).join('\n')} COMMIT;`)
    return output.split('\n').map(line => JSON.parse(line))
  }
  const catalog = [{ slug: 'skin', title: 'Skin', treatments: [{ id: 'facial', name: 'Facial', duration: '60 mins', priceFrom: 1000 }] }]
  const booking = load('lib/booking.ts', {
    uuid: { v4: randomUUID },
    '@/lib/db': { sql, isDatabaseConfigured: () => true },
    '@/lib/services-catalog': { SERVICES_CATALOG: catalog },
    '@/lib/services-catalog-db': { getMergedCatalog: async () => catalog },
  })
  const input = (time = '14:00', branch = 'vi', date = '2030-01-02') => ({
    userId: 'customer', locationId: branch, appointmentDate: date, appointmentTime: time,
    services: [{ categoryId: 'skin', treatmentId: 'facial' }],
    customerName: 'Ada', customerEmail: 'ADA@example.com', customerPhone: '08000000000', paymentMethod: 'paystack',
  })
  const reset = () => psql('TRUNCATE booking_services, bookings')
  const count = () => psql('SELECT count(*) FROM bookings')
  await t.test('two simultaneous customers competing for the last place: exactly one wins', async () => {
    await reset()
    await booking.createPendingBooking(input())
    rendezvous = []
    const results = await Promise.allSettled([booking.createPendingBooking(input()), booking.createPendingBooking(input())])
    t.diagnostic(`last place: ${results.filter(r => r.status === 'fulfilled').length} successful customers; ${await count()} bookings for capacity ${capacity}`)
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
    assert.equal(await count(), '2')
    assert.equal(await psql('SELECT count(*) FROM booking_services'), '2')
    for (const r of results) if (r.status === 'rejected') assert.match(r.reason.message, /slot just got booked/)
  })
  await t.test('an empty slot permits capacity, never an extra claimant', async () => {
    rendezvous = null
    await reset()
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => booking.createPendingBooking(input())))
    t.diagnostic(`empty slot: ${results.filter(r => r.status === 'fulfilled').length} successful customers; ${await count()} bookings for capacity ${capacity}`)
    assert.equal(results.filter(r => r.status === 'fulfilled').length, 2)
    assert.equal(await count(), '2')
  })
  await t.test('overlap, endpoint adjacency, another day, and cancelled rows', async () => {
    await reset()
    capacity = 1
    await booking.createPendingBooking(input())
    await assert.rejects(booking.createPendingBooking(input('14:30')), /slot just got booked/)
    await booking.createPendingBooking(input('15:00'))
    await booking.createPendingBooking(input('14:00', 'vi', '2030-01-03'))
    await booking.createPendingBooking(input('14:00', 'ikoyi'))
    await psql("UPDATE bookings SET status='cancelled' WHERE appointment_time='14:00'")
    await booking.createPendingBooking(input())
    assert.equal(await count(), '5')
  })
  await t.test('failed line item rolls back its parent booking', async () => {
    await reset()
    await psql('ALTER TABLE booking_services ADD CONSTRAINT simulated_item_failure CHECK (false)')
    await assert.rejects(booking.createPendingBooking(input()), { code: '23514' })
    t.diagnostic(`failed line item: ${await count()} parent bookings left behind`)
    assert.equal(await count(), '0')
    assert.equal(await psql('SELECT count(*) FROM booking_services'), '0')
  })
  await psql('DROP TABLE booking_services, bookings; DROP FUNCTION paid_booking_delay()')
})
