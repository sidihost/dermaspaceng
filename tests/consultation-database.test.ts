/** Opt-in integration tests against an isolated loopback PostgreSQL ONLY.
 * createdb consultation_test
 * CONSULTATION_TEST_DATABASE_URL=postgresql:///consultation_test tsx --test tests/consultation-database.test.ts
 * Never uses DATABASE_URL or a Neon project. No email/reminder/network integrations.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFileSync } from 'node:fs'
import { load } from './helpers/route-module'
import * as slots from '../lib/consultation-slots'
import * as mode from '../lib/consultation-mode'
const exec = promisify(execFile)
const url = process.env.CONSULTATION_TEST_DATABASE_URL
async function psql(statement: string) {
  const result = await exec('psql', [
    url!,
    '-X',
    '-qAt',
    '-v',
    'ON_ERROR_STOP=1',
    '-v',
    'VERBOSITY=verbose',
    '-c',
    statement,
  ])
  return result.stdout.trim()
}
function literal(value: unknown) {
  return value == null ? 'NULL' : `'${String(value).replace(/'/g, "''")}'`
}

test(
  'isolated PostgreSQL: simultaneous claims, legacy rows, cancellation/reactivation and index',
  { skip: !url },
  async (t) => {
    assert.match(
      url!,
      /^postgres(?:ql)?:\/\/(?:\/(?:consultation_test)|(?:[^@/]+@)?(?:localhost|127\.0\.0\.1)(?::\d+)?\/consultation_test)$/,
    )
    await psql(`DROP TABLE IF EXISTS consultations; CREATE TABLE consultations (
    id text PRIMARY KEY, location text, appointment_date date, appointment_time varchar,
    status text DEFAULT 'pending', updated_at timestamptz DEFAULT now());`)
    const booking = load('lib/consultation-booking.ts', {
      './db': {
        isDatabaseConfigured: () => true,
        sql: {
          query: (text: string, params: unknown[]) => ({ text, params }),
          transaction: async ([query]: any[], options: any) => {
            assert.equal(options.isolationLevel, 'Serializable')
            const text = query.text.replace(
              /\$(\d+)/g,
              (_: string, n: string) => literal(query.params[Number(n) - 1]),
            )
            try {
              const output = await psql(
                `BEGIN ISOLATION LEVEL SERIALIZABLE; SELECT pg_sleep(0.04); WITH changed AS (${text}) SELECT coalesce(json_agg(changed), '[]') FROM changed; COMMIT;`,
              )
              return [JSON.parse(output)]
            } catch (error: any) {
              const code = String(error.stderr).match(
                /(?:ERROR|FATAL):\s+(40001|40P01|23505)/,
              )?.[1]
              throw Object.assign(new Error(error.stderr), { code })
            }
          },
        },
      },
      './consultation-mode': mode,
      './consultation-slots': slots,
    })
    const row = (
      id: string,
      location = 'vi',
      date = '2030-01-02',
      time = '14:00',
    ) => ({ id, location, appointment_date: date, appointment_time: time })
    for (const indexed of [false, true]) {
      await t.test(
        `20 simultaneous writers, ${indexed ? 'after' : 'before'} manual index`,
        async () => {
          await psql('TRUNCATE consultations')
          if (indexed)
            await psql(
              readFileSync(
                'scripts/671-consultation-slot-uniqueness.sql',
                'utf8',
              ),
            )
          const results = await Promise.allSettled(
            Array.from({ length: 20 }, (_, i) =>
              booking.createConsultation(
                row(
                  `race-${i}`,
                  i % 2 ? 'Victoria Island' : 'vi',
                  '2030-01-02',
                  i % 2 ? '02:00 PM' : '14:00',
                ),
              ),
            ),
          )
          assert.equal(
            results.filter((r) => r.status === 'fulfilled').length,
            1,
          )
          for (const result of results)
            if (result.status === 'rejected')
              assert.equal(result.reason.status, 409, result.reason.message)
          assert.equal(await psql('SELECT count(*) FROM consultations'), '1')
          await booking.createConsultation(row('other-branch', 'ikoyi'))
          await booking.createConsultation(
            row('other-date', 'vi', '2030-01-03'),
          )
          await booking.createConsultation(
            row('other-time', 'vi', '2030-01-02', '15:00'),
          )
          await psql(
            "TRUNCATE consultations; INSERT INTO consultations VALUES ('cancelled', 'Ikoyi', '2030-01-02', '02:00 PM', 'cancelled', now())",
          )
          const revival = await Promise.allSettled([
            booking.updateConsultationStatus('cancelled', 'confirmed'),
            booking.createConsultation(row('new', 'ikoyi')),
          ])
          assert.equal(
            revival.filter((r) => r.status === 'fulfilled').length,
            1,
          )
          assert.equal(
            await psql(
              "SELECT count(*) FROM consultations WHERE status IS DISTINCT FROM 'cancelled'",
            ),
            '1',
          )
        },
      )
    }
    await t.test(
      'legacy NULL/completed status and branch/time aliases hold a slot; cancelling frees it',
      async () => {
        await psql(
          `TRUNCATE consultations; INSERT INTO consultations VALUES ('legacy', ' Victoria Island - 237b Muri Okunola St ', '2030-01-02', '2:00 pm', NULL, now())`,
        )
        await assert.rejects(booking.createConsultation(row('blocked')), {
          status: 409,
        })
        await booking.updateConsultationStatus('legacy', 'completed')
        await assert.rejects(booking.createConsultation(row('still-blocked')), {
          status: 409,
        })
        await booking.updateConsultationStatus('legacy', 'cancelled')
        await booking.createConsultation(row('replacement'))
        await assert.rejects(
          booking.updateConsultationStatus('legacy', 'pending'),
          { status: 409 },
        )
        await assert.rejects(
          booking.updateConsultationStatus('legacy', 'confirmed'),
          { status: 409 },
        )
        assert.equal(
          await psql("SELECT status FROM consultations WHERE id='legacy'"),
          'cancelled',
        )
      },
    )
    await t.test(
      'reactivation racing a fresh booking cannot claim the same slot twice',
      async () => {
        await psql(
          "TRUNCATE consultations; INSERT INTO consultations VALUES ('cancelled', 'Ikoyi', '2030-01-02', '02:00 PM', 'cancelled', now())",
        )
        const results = await Promise.allSettled([
          booking.updateConsultationStatus('cancelled', 'confirmed'),
          booking.createConsultation(row('new', 'ikoyi')),
        ])
        assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
        assert.equal(
          await psql(
            "SELECT count(*) FROM consultations WHERE status IS DISTINCT FROM 'cancelled'",
          ),
          '1',
        )
      },
    )
    await t.test(
      'manual index fails on existing normalised clashes instead of changing customer rows',
      async () => {
        await psql(`DROP INDEX consultations_active_branch_date_time_unique; TRUNCATE consultations;
      INSERT INTO consultations VALUES ('old1','vi','2030-01-02','14:00','pending',now()), ('old2','Victoria Island','2030-01-02','02:00 PM',NULL,now())`)
        await assert.rejects(
          psql(
            readFileSync(
              'scripts/671-consultation-slot-uniqueness.sql',
              'utf8',
            ),
          ),
        )
        assert.equal(await psql('SELECT count(*) FROM consultations'), '2')
      },
    )
    await t.test(
      'a clash from before 2027 keeps its rows, stays editable and does not block the index',
      async () => {
        await psql(`TRUNCATE consultations;
      INSERT INTO consultations VALUES ('past1','vi','2026-12-02','14:00','pending',now()), ('past2','Victoria Island','2026-12-02','02:00 PM','confirmed',now())`)
        for (const indexed of [false, true]) {
          if (indexed)
            await psql(
              readFileSync(
                'scripts/671-consultation-slot-uniqueness.sql',
                'utf8',
              ),
            )
          await booking.updateConsultationStatus('past1', 'confirmed')
          await booking.updateConsultationStatus('past2', 'completed')
          await booking.updateConsultationStatus('past1', 'cancelled')
          await assert.rejects(
            booking.updateConsultationStatus('past1', 'pending'),
            { status: 409 },
          )
          await psql("UPDATE consultations SET status = 'pending'")
        }
        assert.equal(await psql('SELECT count(*) FROM consultations'), '2')
      },
    )
    await psql('DROP TABLE consultations')
  },
)
