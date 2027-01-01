/** Disposable local PostgreSQL only; never uses DATABASE_URL.
 * npm install --prefix /opt/pgt pg tsx
 * createdb appointment_capacity_test
 * APPOINTMENT_TEST_DATABASE_URL=postgresql:///appointment_capacity_test \
 * APPOINTMENT_TEST_PG_MODULE=/opt/pgt/node_modules/pg tsx --test tests/appointment-mutations-database.test.ts
 * Set APPOINTMENT_TEST_BASE_REF=origin/main to replay the original routes' actual
 * UPDATE statements with the original availability preflight (before proof).
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { load } from './helpers/route-module'

const url = process.env.APPOINTMENT_TEST_DATABASE_URL

test('local PostgreSQL: bound appointment mutations on the real booking schema', { skip: !url }, async t => {
  assert.match(url!, /^postgres(?:ql)?:\/\/(?:\/appointment_capacity_test|(?:[^@/]+@)?(?:localhost|127\.0\.0\.1)(?::\d+)?\/appointment_capacity_test)$/)
  const { Pool, types } = createRequire(import.meta.url)(process.env.APPOINTMENT_TEST_PG_MODULE || 'pg')
  types.setTypeParser(1082, (value: string) => value) // Neon HTTP dates are ISO strings.
  const local = new URL(url!); const pool = new Pool({ host: local.hostname || '/var/run/postgresql', port: Number(local.port || 5432), database: 'appointment_capacity_test', user: local.username || process.env.USER || 'root', password: local.password || undefined, max: 20 })
  const query = (text: string, values: unknown[] = []) => pool.query(text, values)
  // Every interpolation is sent to pg as a separate bound parameter, never
  // pasted into text. This catches PostgreSQL's real parameter inference errors.
  const sql: any = (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.reduce((s, part, i) => s + (i ? `$${i}` : '') + part, '')
    return { text, values, then(resolve: any, reject: any) { return query(text, values).then((r: any) => r.rows).then(resolve, reject) } }
  }
  let retries = 0
  sql.transaction = async (queries: any[], options: any) => {
    assert.equal(options.isolationLevel, 'Serializable')
    const client = await pool.connect()
    try {
      await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE')
      const results = []
      for (const q of queries) results.push((await client.query(q.text, q.values)).rows)
      await client.query('COMMIT')
      return results
    } catch (e: any) {
      await client.query('ROLLBACK')
      if (e.code === '40001' || e.code === '40P01') retries++
      throw e
    } finally { client.release() }
  }
  const catalog = [{ slug: 'skin', title: 'Skin', treatments: [{ id: 'facial', name: 'Facial', duration: '60 mins', priceFrom: 1000 }] }]
  const booking = load('lib/booking.ts', {
    uuid: { v4: randomUUID }, '@/lib/db': { sql, isDatabaseConfigured: () => true },
    '@/lib/services-catalog': { SERVICES_CATALOG: catalog }, '@/lib/services-catalog-db': { getMergedCatalog: async () => catalog },
  })
  let mutations = load('lib/booking-mutations.ts', { '@/lib/db': { sql } })
  const base = process.env.APPOINTMENT_TEST_BASE_REF
  if (base) {
    const source = (path: string) => execFileSync('git', ['show', `${base}:${path}`], { encoding: 'utf8' })
    const chat = source('app/api/chat/route.ts')
    const statement = chat.slice(chat.indexOf('        const moved = await sql`')).match(/sql`([\s\S]*?)`/)![1]
    const update = new Function('sql', 'b', 'date', 'time24', `return sql\`${statement}\``)
    const staff = source('app/api/staff/appointments/[id]/route.ts')
    const statusStatement = staff.match(/UPDATE bookings\s+SET status = \$\{next\},\s+updated_at = NOW\(\)\s+WHERE id = \$\{booking.id\}/)![0]
    const set = new Function('sql', 'booking', 'next', `return sql\`${statusStatement}\``)
    mutations = {
      moveBooking: async (id: string, date: string, time: string) => {
        const b = (await query('SELECT * FROM bookings WHERE id = $1', [id])).rows[0]
        const { slots } = await booking.getAvailableSlots({ locationId: b.location_id, date, duration: b.total_duration })
        if (!slots.includes(time) && !(String(b.appointment_date).slice(0, 10) === date && b.appointment_time === time)) return false
        return (await update(sql, b, date, time)).length > 0
      },
      setBookingStatus: async (id: string, status: string) => { await set(sql, { id }, status); return true },
    }
  }
  try {
    // Execute the real table definitions, with only a minimal users parent.
    await query('DROP TABLE IF EXISTS booking_services, bookings, booking_locations, users CASCADE; CREATE TABLE users(id varchar(36) PRIMARY KEY);')
    await query(readFileSync('scripts/300-booking-system-v2.sql', 'utf8'))
    await query(`ALTER TABLE bookings ADD COLUMN subtotal_kobo integer, ADD COLUMN discount_kobo integer DEFAULT 0,
      ADD COLUMN voucher_id uuid, ADD COLUMN voucher_code text;
      INSERT INTO users(id) VALUES ('customer'); TRUNCATE booking_locations CASCADE;
      INSERT INTO booking_locations(id,name,address,phone,whatsapp,slots_per_window) VALUES ('vi','VI','VI','080','080',2), ('ikoyi','Ikoyi','Ikoyi','080','080',2);
      CREATE OR REPLACE FUNCTION appointment_test_delay() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN PERFORM pg_sleep(0.06); RETURN NEW; END $$;
      CREATE TRIGGER appointment_test_delay BEFORE INSERT OR UPDATE ON bookings FOR EACH ROW EXECUTE FUNCTION appointment_test_delay();`)
    const seed = async (time = '14:00', status = 'confirmed', date = '2030-01-02', branch = 'vi', duration = 60) => {
      const id = randomUUID()
      await query(`INSERT INTO bookings(id,user_id,booking_reference,location_id,location_name,appointment_date,appointment_time,total_duration,total_price_kobo,customer_name,customer_email,customer_phone,status,payment_status)
        VALUES ($1,'customer',$2,$3,'Clinic',$4,$5,$6,10000,'Ada','ada@example.com','080',$7,'paid')`, [id, `DS-${id.slice(0, 8)}`, branch, date, time, duration, status])
      return id
    }
    const reset = () => query('TRUNCATE booking_services, bookings')
    const count = async () => Number((await query("SELECT count(*) FROM bookings WHERE status IN ('pending','confirmed','completed') AND appointment_date = '2030-01-02' AND appointment_time = '14:00' AND location_id='vi'")).rows[0].count)
    const create = () => booking.createPendingBooking({ userId: 'customer', locationId: 'vi', appointmentDate: '2030-01-02', appointmentTime: '14:00', services: [{ categoryId: 'skin', treatmentId: 'facial' }], customerName: 'Ada', customerEmail: 'ada@example.com', customerPhone: '080', paymentMethod: 'paystack' })
    for (const action of ['move', 'restore'] as const) {
      await t.test(`${action}: simultaneous requests for last place never exceed capacity`, async () => {
        await reset(); await seed()
        const ids = await Promise.all(Array.from({ length: 8 }, () => seed(action === 'move' ? '17:00' : '14:00', action === 'move' ? 'confirmed' : 'cancelled')))
        const results = await Promise.all(ids.map(id => action === 'move' ? mutations.moveBooking(id, '2030-01-02', '14:00') : mutations.setBookingStatus(id, 'confirmed')))
        t.diagnostic(`${action}: ${results.filter(Boolean).length} accepted of 8; ${await count()} bookings / capacity 2`)
        assert.equal(results.filter(Boolean).length, 1)
        assert.equal(await count(), 2)
      })
    }
    await t.test('mixed creation, moving and restoration share one capacity protocol (10 rounds)', async () => {
      for (let round = 0; round < 10; round++) {
        await reset(); await seed()
        const moving = await seed('17:00'); const restoring = await seed('14:00', 'no_show')
        const results = await Promise.allSettled([create(), mutations.moveBooking(moving, '2030-01-02', '14:00'), mutations.setBookingStatus(restoring, 'completed')])
        const accepted = results.filter(r => r.status === 'fulfilled' && r.value !== false).length
        if (round === 0) t.diagnostic(`mixed: ${accepted} accepted; ${await count()} bookings / capacity 2`)
        assert.equal(accepted, 1, `round ${round}: one last-place winner`)
        assert.equal(await count(), 2)
      }
      t.diagnostic('10 mixed rounds: always exactly 2 bookings / capacity 2')
    })
    if (base) return // Baseline mode proves the three original concurrent entry points above.
    await t.test('overlap blocks, adjacency/day/branch do not; cancelled and no_show release capacity', async () => {
      await reset(); await seed('14:00'); await seed('14:00', 'completed')
      const moving = await seed('17:00')
      assert.equal(await mutations.moveBooking(moving, '2030-01-02', '14:30'), false)
      assert.equal(await mutations.moveBooking(moving, '2030-01-02', '15:00'), true)
      assert.equal(await mutations.moveBooking(moving, '2030-01-03', '14:00'), true)
      const other = await seed('17:00', 'confirmed', '2030-01-02', 'ikoyi')
      assert.equal(await mutations.moveBooking(other, '2030-01-02', '14:00'), true)
      await seed('14:00', 'cancelled'); await seed('14:00', 'no_show')
      assert.equal(await count(), 2)
    })
    await t.test('already oversubscribed appointments can keep their slot and update lifecycle without adding another', async () => {
      await reset(); const active = await seed(); await seed(); await seed()
      assert.equal(await mutations.moveBooking(active, '2030-01-02', '14:00'), true)
      assert.equal(await mutations.setBookingStatus(active, 'completed'), true)
      const inactive = await seed('14:00', 'cancelled')
      assert.equal(await mutations.setBookingStatus(inactive, 'pending'), false)
      assert.equal(await count(), 3)
      assert.equal(await mutations.setBookingStatus(active, 'no_show'), true)
      assert.equal(await count(), 2)
    })
    await t.test('cancelled/completed/no_show bookings cannot be moved; missing rows return false', async () => {
      await reset()
      for (const status of ['cancelled','completed','no_show']) {
        assert.equal(await mutations.moveBooking(await seed('17:00', status), '2030-01-02', '14:00'), false)
      }
      assert.equal(await mutations.setBookingStatus(randomUUID(), 'confirmed'), false)
    })
    await t.test('stale admin commands cannot restore a concurrently cancelled booking', async () => {
      await reset()
      const id = await seed()
      const existing = { id, status: 'confirmed' }
      await query("UPDATE bookings SET status='cancelled' WHERE id=$1", [id])
      const source = readFileSync('app/api/admin/bookings/[id]/route.ts', 'utf8')
      const statements = [...source.matchAll(/const changed = await sql`([\s\S]*?)`/g)]
      assert.equal(statements.length, 3)
      for (const statement of statements) {
        const update = new Function('sql', 'existing', 'next', 'body', `return sql\`${statement[1]}\``)
        assert.equal((await update(sql, existing, 'confirmed', {})).length, 0)
      }
      assert.equal((await query('SELECT status FROM bookings WHERE id=$1', [id])).rows[0].status, 'cancelled')
    })
    t.diagnostic(`real PostgreSQL serialization retries observed: ${retries}`)
  } finally { await pool.end() }
})
