/** Local disposable PostgreSQL ONLY. Never reads DATABASE_URL.
 * REPLAY_TEST_DATABASE_URL=postgresql:///session_replay_test tsx --test tests/session-replay-database.test.ts
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { Pool, types } from 'pg'
import { createReplayStore, decodeReplayBatch } from '../lib/session-replay-store'
import { replayFixture as sampleEvents } from './helpers/session-replay-fixture'

const url = process.env.REPLAY_TEST_DATABASE_URL
test('session replay uses real PostgreSQL: schema, storage, race limits and deletion', { skip: !url }, async t => {
  assert.match(url!, /^postgres(?:ql)?:\/\/(?:\/session_replay_test|(?:[^@/]+@)?(?:localhost|127\.0\.0\.1)(?::\d+)?\/session_replay_test)$/)
  types.setTypeParser(1082, value => value)
  const u = new URL(url!)
  const pool = new Pool({ host: u.hostname || '/var/run/postgresql', database: 'session_replay_test', user: u.username || 'root', port: Number(u.port || 5432), max: 12 })
  const db = (text: string, params: unknown[] = []) => pool.query(text, params)
  const store = createReplayStore(db)
  const payload = gzipSync(JSON.stringify(sampleEvents()))
  const storedBytes = decodeReplayBatch(payload).gzip.length
  const start = () => store.start({ userId: 'customer', path: '/services', width: 390, height: 844 })
  try {
    await db('DROP TABLE IF EXISTS replay_chunks, replay_sessions, replay_settings, users CASCADE')
    assert.equal((await store.settings()).available, false)
    await db('CREATE TABLE users(id varchar(36) PRIMARY KEY, first_name text, last_name text); INSERT INTO users VALUES (\'admin\',\'Admin\',\'Owner\'),(\'customer\',\'Ada\',\'Test\')')
    await db(readFileSync('scripts/731-first-party-session-replay.sql', 'utf8'))
    await db(readFileSync('scripts/731-first-party-session-replay.sql', 'utf8'))
    await t.test('schema is idempotent and recording stays off until configured', async () => {
      assert.deepEqual(await store.settings(), { available: true, enabled: false, retentionDays: 7, dailyLimitMb: 100, usedBytesToday: 0 })
      assert.equal(await start(), null)
      await store.configure({ enabled: true, retentionDays: 7, dailyLimitMb: 10 }, 'admin')
    })
    const session = (await start())!
    await t.test('opaque upload token, initial snapshot, sequence and retries are enforced', async () => {
      assert.ok(session.token.length === 64)
      assert.equal(await store.append(session.id, '0'.repeat(64), 0, payload), 'stopped')
      assert.equal(await store.append(session.id, '0'.repeat(64), 0, new Uint8Array([1, 2, 3])), 'stopped', 'unknown capabilities are rejected before decompression')
      assert.equal(await store.append(session.id, session.token, 2, payload), 'stopped')
      await assert.rejects(store.append(session.id, session.token, 0, gzipSync(JSON.stringify([sampleEvents()[3]]))))
      const results = await Promise.all(Array.from({ length: 8 }, () => store.append(session.id, session.token, 0, payload)))
      assert.ok(results.every(r => r === 'accepted'))
      assert.equal(Number((await db('SELECT count(*) FROM replay_chunks')).rows[0].count), 1)
      assert.equal((await store.settings()).usedBytesToday, storedBytes)
      const detail = await store.detail(session.id)
      assert.equal(detail.event_count, 4); assert.equal(detail.page_count, 1)
      assert.equal(detail.customer_name, 'Ada Test')
      assert.ok(!JSON.stringify(await store.events(session.id)).includes('private-'))
      assert.equal((await store.list({})).length, 1)
      assert.equal((await store.list({ device: 'desktop' })).length, 0)
      assert.equal((await store.list({ userId: 'someone-else' })).length, 0)
    })
    await t.test('server switch stops uploads and new sessions immediately', async () => {
      await store.configure({ enabled: false, retentionDays: 7, dailyLimitMb: 10 }, 'admin')
      assert.equal(await start(), null)
      const next = gzipSync(JSON.stringify([{ type: 3, timestamp: 62000, data: { source: 3, id: 1, x: 0, y: 100 } }]))
      assert.equal(await store.append(session.id, session.token, 1, next), 'stopped')
      assert.ok(await store.detail(session.id), 'old recordings remain watchable while disabled')
      await store.configure({ enabled: true, retentionDays: 7, dailyLimitMb: 10 }, 'admin')
    })
    await t.test('simultaneous sessions cannot overrun the remaining daily byte budget', async () => {
      const sessions = await Promise.all(Array.from({ length: 8 }, start))
      await db('UPDATE replay_settings SET daily_bytes = 10 * 1048576 - $1', [storedBytes])
      const results = await Promise.all(sessions.map(s => store.append(s!.id, s!.token, 0, payload)))
      assert.equal(results.filter(r => r === 'accepted').length, 1)
      assert.equal((await store.settings()).usedBytesToday, 10 * 1048576)
      assert.equal(await start(), null)
      t.diagnostic('8 concurrent first batches: 1 accepted; exact 10 MB daily cap, no overshoot')
    })
    await t.test('UTC rollover resets byte and new-session counters', async () => {
      await db("UPDATE replay_settings SET usage_day = (now() AT TIME ZONE 'UTC')::date - 1, daily_bytes = 999999999, daily_sessions = 2000")
      assert.ok(await start())
      assert.equal((await store.settings()).usedBytesToday, 0)
    })
    await t.test('session byte, age and daily issuance limits fail closed', async () => {
      const s = (await start())!
      await db('UPDATE replay_sessions SET raw_bytes = 16777216 WHERE id = $1', [s.id])
      assert.equal(await store.append(s.id, s.token, 0, payload), 'stopped')
      await db("UPDATE replay_sessions SET raw_bytes = 0, started_at = now() - interval '16 minutes' WHERE id = $1", [s.id])
      assert.equal(await store.append(s.id, s.token, 0, payload), 'stopped')
      await db('UPDATE replay_settings SET daily_sessions = 2000')
      assert.equal(await start(), null)
      await db('UPDATE replay_settings SET daily_sessions = 0')
    })
    await t.test('keyset pagination does not repeat rows when a newer visit arrives', async () => {
      for (let i = 0; i < 34; i++) { const s = (await start())!; await store.append(s.id, s.token, 0, payload) }
      const first = (await store.list({})).slice(0, 30)
      assert.equal(first.length, 30)
      const extra = (await start())!; await store.append(extra.id, extra.token, 0, payload)
      const last = first[first.length - 1]
      const second = await store.list({ before: { at: last.started_at, id: last.id } })
      assert.ok(second.length > 0)
      assert.ok(second.every(row => !first.some(old => old.id === row.id) && row.id !== extra.id))
    })
    await t.test('database admission limits reject excess work before decoding', async () => {
      const s = (await start())!
      await db('UPDATE replay_sessions SET ingest_attempts = 30, ingest_window_at = now() WHERE id = $1', [s.id])
      assert.equal(await store.append(s.id, s.token, 0, new Uint8Array([1, 2, 3])), 'stopped')
      await db('UPDATE replay_sessions SET ingest_attempts = 0 WHERE id = $1', [s.id])
      await db('UPDATE replay_settings SET ingest_attempts = 240, ingest_window_at = now()')
      assert.equal(await store.append(s.id, s.token, 0, new Uint8Array([1, 2, 3])), 'stopped')
      await db('UPDATE replay_settings SET ingest_attempts = 0')
    })
    await t.test('expiry is denied before cleanup, and cleanup cascades to event chunks even while off', async () => {
      await db("UPDATE replay_sessions SET started_at = now() - interval '8 days' WHERE id = $1", [session.id])
      assert.equal(await store.detail(session.id), null)
      assert.equal((await store.events(session.id)).length, 0)
      await store.configure({ enabled: false, retentionDays: 7, dailyLimitMb: 10 }, 'admin')
      assert.equal(Number((await db('SELECT count(*) FROM replay_chunks WHERE session_id = $1', [session.id])).rows[0].count), 0)
    })
    await t.test('manual recording deletion and customer deletion remove chunks', async () => {
      await store.configure({ enabled: true, retentionDays: 7, dailyLimitMb: 10 }, 'admin')
      const s = (await start())!
      await store.append(s.id, s.token, 0, payload)
      await store.remove(s.id)
      assert.equal(await store.detail(s.id), null)
      const s2 = (await start())!
      await store.append(s2.id, s2.token, 0, payload)
      await db("DELETE FROM users WHERE id = 'customer'")
      assert.equal(Number((await db('SELECT count(*) FROM replay_sessions')).rows[0].count), 0)
      assert.equal(Number((await db('SELECT count(*) FROM replay_chunks')).rows[0].count), 0)
    })
  } finally { await pool.end() }
})
