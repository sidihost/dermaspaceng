import 'server-only'
import { sql } from '@/lib/db'
import { STAY_ANSWER_WINDOW_SECONDS, stayLifetimeSeconds } from '@/lib/stay-signed-in'

/**
 * Database half of "Stay signed in?".
 *
 * Both queries only ever touch the row whose id is in the caller's own
 * HttpOnly cookie, and both refuse admin "login as user" sessions, which are
 * capped at 4 hours and must never be asked or extended. The impersonation
 * columns are read through `to_jsonb` so a database without
 * scripts/430-admin-impersonation.sql still works.
 */
export async function canAnswerStayPrompt(sessionId: string): Promise<boolean> {
  try {
    const rows = await sql`
      SELECT 1
      FROM sessions s
      WHERE s.id = ${sessionId}
        AND s.expires_at > NOW()
        AND s.created_at > NOW() - make_interval(secs => ${STAY_ANSWER_WINDOW_SECONDS}::int)
        AND to_jsonb(s)->>'impersonator_id' IS NULL
        AND COALESCE(s.device_info, '') NOT LIKE '[Impersonation]%'
      LIMIT 1
    `
    return rows.length > 0
  } catch (err) {
    console.error('[stay-signed-in] lookup failed:', err)
    return false
  }
}

export interface StayResult {
  userId: string
  secondsLeft: number
}

/**
 * Set the session length for the answer. Counted from `created_at`, so
 * answering twice can never push a session past its cap. Returns null when
 * this session may not be changed.
 */
export async function applyStayChoice(sessionId: string, stay: boolean): Promise<StayResult | null> {
  const rows = await sql`
    UPDATE sessions s
    SET expires_at = s.created_at + make_interval(secs =>
      CASE WHEN COALESCE(u.role, 'user') = 'user'
        THEN ${stayLifetimeSeconds(stay, 'user')}::int
        ELSE ${stayLifetimeSeconds(stay, 'staff')}::int
      END)
    FROM users u
    WHERE s.id = ${sessionId}
      AND u.id = s.user_id
      AND COALESCE((to_jsonb(u)->>'is_active')::boolean, true)
      AND s.expires_at > NOW()
      AND s.created_at > NOW() - make_interval(secs => ${STAY_ANSWER_WINDOW_SECONDS}::int)
      AND to_jsonb(s)->>'impersonator_id' IS NULL
      AND COALESCE(s.device_info, '') NOT LIKE '[Impersonation]%'
    RETURNING s.user_id, EXTRACT(EPOCH FROM (s.expires_at - NOW()))::int AS seconds_left
  `
  const row = rows[0]
  if (!row) return null
  return { userId: String(row.user_id), secondsLeft: Math.max(0, Number(row.seconds_left)) }
}
