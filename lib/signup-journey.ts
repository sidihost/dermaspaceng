import { sql } from '@/lib/db'
import { consentFromCookie } from '@/lib/cookie-consent'
import {
  sanitizeSignupEventInput,
  type RawSignupJourneyRow,
  type SignupEventType,
  type SignupStep,
} from '@/lib/signup-journey-helpers'

let schemaReadyPromise: Promise<void> | null = null

/**
 * Ensures the lightweight `signup_journey_events` table exists before reads or writes.
 * Cached per process so it adds zero overhead after first run.
 */
export async function ensureSignupJourneySchema(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await sql`
        CREATE TABLE IF NOT EXISTS signup_journey_events (
          id BIGSERIAL PRIMARY KEY,
          attempt_id TEXT NOT NULL,
          user_id TEXT NULL,
          email TEXT NULL,
          full_name TEXT NULL,
          step TEXT NOT NULL,
          event_type TEXT NOT NULL,
          error_code TEXT NULL,
          error_message TEXT NULL,
          metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
          ip_address TEXT NULL,
          user_agent TEXT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `
      await sql`
        CREATE INDEX IF NOT EXISTS idx_signup_journey_attempt_created
          ON signup_journey_events (attempt_id, created_at ASC)
      `
      await sql`
        CREATE INDEX IF NOT EXISTS idx_signup_journey_created_desc
          ON signup_journey_events (created_at DESC)
      `
    })().catch((err) => {
      schemaReadyPromise = null
      throw err
    })
  }
  return schemaReadyPromise
}

export interface RecordSignupJourneyParams {
  request?: Pick<Request, 'headers'>
  attemptId?: string | null
  userId?: string | null
  email?: string | null
  fullName?: string | null
  step: SignupStep
  eventType: SignupEventType
  errorCode?: string | null
  errorMessage?: string | null
  metadata?: Record<string, unknown>
  ipAddress?: string | null
  userAgent?: string | null
  clientOnly?: boolean
}

/**
 * Best-effort writer for signup journey telemetry. Never throws so signup
 * reliability is completely unaffected even if analytics storage hiccups.
 */
export async function recordSignupJourneyEvent(
  params: RecordSignupJourneyParams,
): Promise<boolean> {
  if (!consentFromCookie(params.request?.headers.get('cookie') || '')?.analytics) return false
  try {
    const fallbackAttempt =
      !params.attemptId && params.email
        ? `srv_${Buffer.from(params.email.toLowerCase().trim()).toString('base64url').slice(0, 40)}`
        : params.attemptId

    const sanitized = sanitizeSignupEventInput(
      {
        attemptId: fallbackAttempt,
        userId: params.userId,
        email: params.email,
        fullName: params.fullName,
        step: params.step,
        eventType: params.eventType,
        errorCode: params.errorCode,
        errorMessage: params.errorMessage,
        metadata: params.metadata,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
      },
      { clientOnly: params.clientOnly },
    )

    if (!sanitized) return false

    await ensureSignupJourneySchema()
    await sql`
      INSERT INTO signup_journey_events (
        attempt_id,
        user_id,
        email,
        full_name,
        step,
        event_type,
        error_code,
        error_message,
        metadata,
        ip_address,
        user_agent
      )
      VALUES (
        ${sanitized.attemptId},
        ${sanitized.userId},
        ${sanitized.email},
        ${sanitized.fullName},
        ${sanitized.step},
        ${sanitized.eventType},
        ${sanitized.errorCode},
        ${sanitized.errorMessage},
        ${JSON.stringify(sanitized.metadata)}::jsonb,
        ${sanitized.ipAddress},
        ${sanitized.userAgent}
      )
    `
    return true
  } catch (err) {
    console.error('[signup-journey] record failed:', err)
    return false
  }
}

/**
 * Loads recent signup journey events for the admin Activity Log view.
 */
export async function listRecentSignupJourneyRows(
  days: number = 30,
  maxRows: number = 2500,
): Promise<RawSignupJourneyRow[]> {
  await ensureSignupJourneySchema()
  const safeDays = Math.min(Math.max(Math.floor(days), 1), 90)
  const safeLimit = Math.min(Math.max(Math.floor(maxRows), 100), 5000)

  const rows = (await sql`
    SELECT
      id,
      attempt_id,
      user_id,
      email,
      full_name,
      step,
      event_type,
      error_code,
      error_message,
      metadata,
      ip_address,
      user_agent,
      created_at
    FROM signup_journey_events
    WHERE created_at >= NOW() - (${safeDays} * INTERVAL '1 day')
    ORDER BY created_at DESC
    LIMIT ${safeLimit}
  `) as RawSignupJourneyRow[]

  return rows
}
