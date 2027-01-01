import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'
import { query } from './db'
import { REPLAY_LIMITS, REPLAY_OFF, type ReplayEvent, type ReplaySettings } from './session-replay'
import { sanitizeReplayEvents } from './session-replay-sanitize'

export type ReplayQuery = (text: string, params?: unknown[]) => Promise<{ rows: any[] }>
const hash = (token: string) => createHash('sha256').update(token).digest('hex')
export const validReplayId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)

export function decodeReplayBatch(compressed: Uint8Array): { events: ReplayEvent[]; raw: Buffer; gzip: Buffer } {
  if (!compressed.byteLength || compressed.byteLength > REPLAY_LIMITS.batchGzip) throw new Error('Recording batch too large')
  const inflated = gunzipSync(compressed, { maxOutputLength: REPLAY_LIMITS.batchRaw })
  const events = sanitizeReplayEvents(JSON.parse(inflated.toString('utf8')))
  if (!events.length || events.some((e, i) => i > 0 && e.timestamp < events[i - 1].timestamp) ||
      events[events.length - 1].timestamp - events[0].timestamp > REPLAY_LIMITS.durationMs) throw new Error('Invalid recording timeline')
  const raw = Buffer.from(JSON.stringify(events))
  const gzip = gzipSync(raw)
  if (raw.length > REPLAY_LIMITS.batchRaw || gzip.length > REPLAY_LIMITS.batchGzip) throw new Error('Recording batch too large')
  return { events, raw, gzip }
}

const retentionFilter = `s.started_at > now() - make_interval(days => cfg.retention_days)`

/** Injection is for local PostgreSQL integration tests, not a second data store. */
export function createReplayStore(db: ReplayQuery = query) {
  async function settings(): Promise<ReplaySettings> {
    try {
      const { rows } = await db(`SELECT enabled, retention_days, daily_limit_mb,
        CASE WHEN usage_day = (now() AT TIME ZONE 'UTC')::date THEN daily_bytes ELSE 0 END AS used
        FROM replay_settings WHERE singleton = true`)
      if (!rows[0]) return { ...REPLAY_OFF }
      return { available: true, enabled: rows[0].enabled, retentionDays: Number(rows[0].retention_days),
        dailyLimitMb: Number(rows[0].daily_limit_mb), usedBytesToday: Number(rows[0].used) }
    } catch { return { ...REPLAY_OFF } }
  }
  async function cleanup(force = false): Promise<number> {
    const { rows } = await db(`WITH due AS (
      UPDATE replay_settings SET last_cleanup_at = now()
      WHERE singleton = true AND ($1::boolean OR last_cleanup_at < now() - interval '1 hour')
      RETURNING retention_days
    ), removed AS (
      DELETE FROM replay_sessions s USING due
      WHERE s.started_at <= now() - make_interval(days => due.retention_days) RETURNING s.id
    ) SELECT count(*)::int AS deleted FROM removed`, [force])
    return Number(rows[0]?.deleted || 0)
  }
  async function start(input: { userId: string | null; path: string; width: number; height: number }) {
    const id = randomUUID(), token = randomBytes(32).toString('hex')
    const { rows } = await db(`WITH cfg AS (
      SELECT * FROM replay_settings WHERE singleton = true FOR UPDATE
    ), allowed AS (
      UPDATE replay_settings p SET
        usage_day = (now() AT TIME ZONE 'UTC')::date,
        daily_bytes = CASE WHEN cfg.usage_day = (now() AT TIME ZONE 'UTC')::date THEN cfg.daily_bytes ELSE 0 END,
        daily_sessions = CASE WHEN cfg.usage_day = (now() AT TIME ZONE 'UTC')::date THEN cfg.daily_sessions + 1 ELSE 1 END
      FROM cfg WHERE p.singleton = true AND cfg.enabled
        AND (cfg.usage_day <> (now() AT TIME ZONE 'UTC')::date OR (
          cfg.daily_sessions < $8 AND cfg.daily_bytes < cfg.daily_limit_mb * 1048576::bigint))
      RETURNING p.singleton
    ) INSERT INTO replay_sessions (id, upload_token_hash, user_id, entry_path, width, height, device)
      SELECT $1::uuid, $2, $3, $4, $5, $6, $7 FROM allowed RETURNING id`,
    [id, hash(token), input.userId, input.path, input.width, input.height, input.width < 768 ? 'phone' : 'desktop', REPLAY_LIMITS.sessionsPerDay])
    return rows[0] ? { id, token } : null
  }
  async function append(id: string, token: string, seq: number, compressed: Uint8Array) {
    // Verify the capability and switch BEFORE inflate/JSON/CSS parsing. Rate
    // limits are in our database, not a third-party analytics/rate-limit store.
    // Keep lock order cfg -> session, matching the transactional insert below.
    const admission = await db(`WITH eligible AS (
      SELECT s.id FROM replay_sessions s CROSS JOIN replay_settings cfg
      WHERE cfg.singleton = true AND cfg.enabled AND s.id = $1::uuid AND s.upload_token_hash = $2
        AND s.next_seq >= $3 AND s.started_at > now() - interval '15 minutes' AND ${retentionFilter}
        AND s.raw_bytes < $4 AND s.compressed_bytes < $5
        AND (s.ingest_window_at < date_trunc('minute', now()) OR s.ingest_attempts < 30)
        AND (cfg.usage_day <> (now() AT TIME ZONE 'UTC')::date OR cfg.daily_bytes < cfg.daily_limit_mb * 1048576::bigint)
    ), budget AS (
      UPDATE replay_settings cfg SET ingest_window_at = date_trunc('minute', now()),
        ingest_attempts = CASE WHEN cfg.ingest_window_at < date_trunc('minute', now()) THEN 1 ELSE cfg.ingest_attempts + 1 END
      WHERE cfg.singleton = true AND cfg.enabled AND EXISTS (SELECT 1 FROM eligible)
        AND (cfg.ingest_window_at < date_trunc('minute', now()) OR cfg.ingest_attempts < 240)
      RETURNING cfg.singleton
    ) UPDATE replay_sessions s SET ingest_window_at = date_trunc('minute', now()),
        ingest_attempts = CASE WHEN s.ingest_window_at < date_trunc('minute', now()) THEN 1 ELSE s.ingest_attempts + 1 END
      FROM budget WHERE s.id = $1::uuid AND s.upload_token_hash = $2
        AND EXISTS (SELECT 1 FROM eligible)
        AND (s.ingest_window_at < date_trunc('minute', now()) OR s.ingest_attempts < 30)
      RETURNING s.id`, [id, hash(token), seq, REPLAY_LIMITS.sessionRaw, REPLAY_LIMITS.sessionGzip])
    if (!admission.rows.length) return 'stopped' as const
    const batch = decodeReplayBatch(compressed)
    if (seq === 0 && (!batch.events.some(e => e.type === 2) || !batch.events.some(e => e.type === 4))) throw new Error('First batch requires a snapshot')
    const first = batch.events[0].timestamp, last = batch.events[batch.events.length - 1].timestamp
    const pageCount = batch.events.filter(e => e.type === 5 && e.data.tag === 'route').length
    const { rows } = await db(`WITH cfg AS (
      SELECT * FROM replay_settings WHERE singleton = true FOR UPDATE
    ), session AS (
      SELECT s.* FROM replay_sessions s CROSS JOIN cfg
      WHERE s.id = $1::uuid AND s.upload_token_hash = $2 FOR UPDATE OF s
    ), inserted AS (
      INSERT INTO replay_chunks (session_id, seq, payload)
      SELECT s.id, $3, decode($4, 'base64') FROM session s CROSS JOIN cfg
      WHERE cfg.enabled AND s.next_seq = $3
        AND s.started_at > now() - interval '15 minutes' AND ${retentionFilter}
        AND s.compressed_bytes + $5 <= $11 AND s.raw_bytes + $6 <= $12
        AND $10 - COALESCE(s.first_event_ms, $9) <= $13
        AND (s.last_event_ms IS NULL OR $9 >= s.last_event_ms)
        AND (CASE WHEN cfg.usage_day = (now() AT TIME ZONE 'UTC')::date THEN cfg.daily_bytes ELSE 0 END) + $5 <= cfg.daily_limit_mb * 1048576::bigint
      ON CONFLICT DO NOTHING RETURNING session_id
    ), updated_session AS (
      UPDATE replay_sessions s SET next_seq = s.next_seq + 1, last_event_at = now(),
        first_event_ms = COALESCE(s.first_event_ms, $9), last_event_ms = $10,
        duration_ms = ($10 - COALESCE(s.first_event_ms, $9))::int,
        compressed_bytes = s.compressed_bytes + $5, raw_bytes = s.raw_bytes + $6,
        event_count = s.event_count + $7, page_count = s.page_count + $8
      FROM inserted WHERE s.id = inserted.session_id RETURNING s.id
    ) UPDATE replay_settings p SET usage_day = (now() AT TIME ZONE 'UTC')::date,
        daily_bytes = (CASE WHEN cfg.usage_day = (now() AT TIME ZONE 'UTC')::date THEN cfg.daily_bytes ELSE 0 END) + $5,
        daily_sessions = CASE WHEN cfg.usage_day = (now() AT TIME ZONE 'UTC')::date THEN cfg.daily_sessions ELSE 0 END
      FROM cfg, updated_session WHERE p.singleton = true RETURNING updated_session.id`,
    [id, hash(token), seq, batch.gzip.toString('base64'), batch.gzip.length, batch.raw.length,
      batch.events.length, pageCount, first, last, REPLAY_LIMITS.sessionGzip, REPLAY_LIMITS.sessionRaw, REPLAY_LIMITS.durationMs])
    if (rows.length) return 'accepted' as const
    // Retry after a lost response: same (server-issued session, sequence) is
    // acknowledged without storing it twice or charging the budget twice.
    const duplicate = await db(`SELECT 1 FROM replay_chunks c JOIN replay_sessions s ON s.id = c.session_id
      WHERE c.session_id = $1::uuid AND s.upload_token_hash = $2 AND c.seq = $3`, [id, hash(token), seq])
    return duplicate.rows.length ? 'accepted' as const : 'stopped' as const
  }
  async function list(input: { userId?: string | null; device?: string | null; before?: { at: string; id: string } | null }) {
    return (await db(`SELECT s.id, s.user_id,
      CASE WHEN u.id IS NOT NULL THEN concat_ws(' ', u.first_name, u.last_name) ELSE NULL END AS customer_name,
      to_char(s.started_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS started_at,
      s.last_event_at, s.duration_ms, s.entry_path, s.device, s.width, s.height,
      s.page_count, s.event_count, s.compressed_bytes
      FROM replay_sessions s CROSS JOIN replay_settings cfg LEFT JOIN users u ON u.id = s.user_id
      WHERE cfg.singleton = true AND s.event_count > 0 AND ${retentionFilter}
        AND ($1::text IS NULL OR s.user_id = $1) AND ($2::text IS NULL OR s.device = $2)
        AND ($3::timestamptz IS NULL OR (s.started_at, s.id) < ($3::timestamptz, $4::uuid))
      ORDER BY s.started_at DESC, s.id DESC LIMIT 31`,
    [input.userId || null, input.device || null, input.before?.at || null, input.before?.id || null])).rows
  }
  async function detail(id: string) {
    const { rows } = await db(`SELECT s.id, s.user_id, s.started_at, s.last_event_at, s.entry_path,
      s.device, s.width, s.height, s.page_count, s.event_count, s.compressed_bytes, s.duration_ms,
      concat_ws(' ', u.first_name, u.last_name) AS customer_name
      FROM replay_sessions s CROSS JOIN replay_settings cfg LEFT JOIN users u ON u.id = s.user_id
      WHERE s.id = $1::uuid AND cfg.singleton = true AND s.event_count > 0 AND ${retentionFilter}`, [id])
    return rows[0] || null
  }
  async function events(id: string): Promise<ReplayEvent[]> {
    const { rows } = await db(`SELECT encode(c.payload, 'base64') AS payload FROM replay_chunks c
      JOIN replay_sessions s ON s.id = c.session_id CROSS JOIN replay_settings cfg
      WHERE s.id = $1::uuid AND cfg.singleton = true AND ${retentionFilter} ORDER BY c.seq`, [id])
    return rows.flatMap(row => decodeReplayBatch(Buffer.from(row.payload, 'base64')).events)
  }
  async function configure(input: { enabled: boolean; retentionDays: number; dailyLimitMb: number }, adminId: string) {
    await db(`UPDATE replay_settings SET enabled = $1, retention_days = $2, daily_limit_mb = $3,
      updated_by = $4, updated_at = now() WHERE singleton = true`, [input.enabled, input.retentionDays, input.dailyLimitMb, adminId])
    await cleanup(true)
    return settings()
  }
  async function remove(id: string) { await db('DELETE FROM replay_sessions WHERE id = $1::uuid', [id]) }
  return { settings, start, append, cleanup, list, detail, events, configure, remove }
}
export const replayStore = createReplayStore()
