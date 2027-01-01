import { NextResponse } from 'next/server'
import { randomUUID } from 'node:crypto'
import { getCurrentUser } from '@/lib/auth'
import { isDatabaseConfigured, query } from '@/lib/db'
import { CONSENT_MAX_AGE, CONSENT_VERSION, parseConsent } from '@/lib/cookie-consent'
import { MAX_PREFERENCE_BODY_BYTES, parsePreferenceEntries } from '@/lib/account-preferences-contract'

export const dynamic = 'force-dynamic'

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}
function unavailable() { return json({ source: 'browser' }, 503) }

type PreferenceRow = { browser_preferences: unknown; cookie_consent: unknown }
const mergedEntriesSql = `(
  SELECT COALESCE(jsonb_object_agg(key, value), '{}'::jsonb)
  FROM (
    SELECT DISTINCT ON (key) key, value
    FROM (
      SELECT key, value, 0 AS priority FROM jsonb_each(user_preferences.browser_preferences)
      UNION ALL
      SELECT key, value, 1 AS priority FROM jsonb_each(EXCLUDED.browser_preferences)
    ) candidates
    ORDER BY key, (value->>'updatedAt')::numeric DESC, priority ASC
  ) winners
)`
function response(userId: string, row?: PreferenceRow) {
  return json({
    userId,
    entries: parsePreferenceEntries(row?.browser_preferences ?? {}) ?? {},
    consent: parseConsent(JSON.stringify(row?.cookie_consent ?? null)),
    source: 'database',
  })
}

export async function GET() {
  if (!isDatabaseConfigured()) return unavailable()
  try {
    const user = await getCurrentUser()
    if (!user) return json({ error: 'Not authenticated' }, 401)
    const { rows } = await query<PreferenceRow>(
      'SELECT browser_preferences, cookie_consent FROM user_preferences WHERE user_id = $1 LIMIT 1',
      [user.id],
    )
    return response(user.id, rows[0])
  } catch { return unavailable() }
}

/** Bound the stream itself: Content-Length is optional and not trusted. */
async function readBody(request: Request): Promise<string | null> {
  if (!request.body) return ''
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let text = ''
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > MAX_PREFERENCE_BODY_BYTES) {
        await reader.cancel()
        return null
      }
      text += decoder.decode(value, { stream: true })
    }
    return text + decoder.decode()
  } finally { reader.releaseLock() }
}

export async function PATCH(request: Request) {
  const origin = request.headers.get('origin')
  if (origin !== null && origin !== new URL(request.url).origin) return json({ error: 'Origin not allowed' }, 403)
  if (!isDatabaseConfigured()) return unavailable()
  try {
    const user = await getCurrentUser()
    if (!user) return json({ error: 'Not authenticated' }, 401)
    let body: Record<string, unknown>
    try {
      const raw = await readBody(request)
      if (raw === null) return json({ error: 'Body too large' }, 413)
      body = JSON.parse(raw)
    } catch { return json({ error: 'Invalid JSON' }, 400) }
    if (!body || typeof body !== 'object' || Array.isArray(body) || typeof body.userId !== 'string') {
      return json({ error: 'Invalid body' }, 400)
    }
    // A queued write belonging to a previous login must never reach this account.
    if (body.userId !== user.id) return json({ error: 'Account changed' }, 409)
    const now = Date.now()
    const entries = body.entries === undefined ? {} : parsePreferenceEntries(body.entries, now)
    const consent = body.consent === undefined ? null : parseConsent(JSON.stringify(body.consent), now)
    if (!entries || (body.consent !== undefined && !consent) ||
        Object.keys(body).some(key => !['userId', 'entries', 'consent'].includes(key)) ||
        (body.entries === undefined && body.consent === undefined)) {
      return json({ error: 'Invalid preferences or consent' }, 400)
    }
    // ON CONFLICT holds the row lock; each expression sees the latest row, not
    // a prior SELECT snapshot. Disjoint keys survive concurrent tab writes.
    const { rows } = await query<PreferenceRow>(`
      INSERT INTO user_preferences (id, user_id, browser_preferences, cookie_consent)
      VALUES ($1, $2, $3::jsonb, $4::jsonb)
      ON CONFLICT (user_id) DO UPDATE SET
        browser_preferences = ${mergedEntriesSql},
        cookie_consent = (
          SELECT CASE
            WHEN EXCLUDED.cookie_consent IS NULL THEN user_preferences.cookie_consent
            WHEN NOT current_valid THEN EXCLUDED.cookie_consent
            WHEN (EXCLUDED.cookie_consent->>'updatedAt')::numeric >
                 (user_preferences.cookie_consent->>'updatedAt')::numeric THEN EXCLUDED.cookie_consent
            WHEN (EXCLUDED.cookie_consent->>'updatedAt')::numeric =
                 (user_preferences.cookie_consent->>'updatedAt')::numeric THEN
              jsonb_build_object(
                'version', $5::int,
                'updatedAt', EXCLUDED.cookie_consent->'updatedAt',
                'analytics', (EXCLUDED.cookie_consent->>'analytics')::boolean AND (user_preferences.cookie_consent->>'analytics')::boolean,
                'marketing', (EXCLUDED.cookie_consent->>'marketing')::boolean AND (user_preferences.cookie_consent->>'marketing')::boolean,
                'device', (EXCLUDED.cookie_consent->>'device')::boolean AND (user_preferences.cookie_consent->>'device')::boolean
              )
            ELSE user_preferences.cookie_consent END
          FROM (
            SELECT CASE WHEN
              user_preferences.cookie_consent->'version' = to_jsonb($5::int) AND
              jsonb_typeof(user_preferences.cookie_consent->'updatedAt') = 'number' AND
              jsonb_typeof(user_preferences.cookie_consent->'analytics') = 'boolean' AND
              jsonb_typeof(user_preferences.cookie_consent->'marketing') = 'boolean' AND
              jsonb_typeof(user_preferences.cookie_consent->'device') = 'boolean'
            THEN (user_preferences.cookie_consent->>'updatedAt')::numeric <= $6::numeric AND
                 (user_preferences.cookie_consent->>'updatedAt')::numeric > $7::numeric
            ELSE false END AS current_valid
          ) validity
        )
      WHERE (SELECT count(*) FROM jsonb_object_keys(${mergedEntriesSql})) <= 100
        AND octet_length((${mergedEntriesSql})::text) <= ${MAX_PREFERENCE_BODY_BYTES}
      RETURNING browser_preferences, cookie_consent
    `, [randomUUID(), user.id, JSON.stringify(entries), consent ? JSON.stringify(consent) : null,
      CONSENT_VERSION, now, now - CONSENT_MAX_AGE * 1000])
    if (!rows[0]) return json({ error: 'Stored preferences limit exceeded' }, 413)
    return response(user.id, rows[0])
  } catch { return unavailable() }
}
