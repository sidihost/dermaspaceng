import 'server-only'
import { sql } from '@/lib/db'
import { sendBirthdayEmail } from '@/lib/email'
import { hasPastVisit } from '@/lib/recap-history'
import {
  BELATED_WISH_DAYS,
  daysSinceBirthday,
  evaluateBirthdayRecipients,
  getLagosDateParts,
  type BirthdayCandidateRow,
} from '@/lib/birthday-cron'

export type BirthdayWishResult =
  | { status: 'sent' | 'already_sent' | 'failed'; email: string }
  | { status: 'not_found' | 'no_email' | 'not_birthday' }

/**
 * Sends one customer their birthday email. The daily job, sign-up, a birthday
 * added in settings and the admin button all go through here, so nobody gets
 * it twice on the same day whichever of them runs first.
 *
 * The day is claimed on the user row before the email goes out and handed back
 * if delivery fails, so a retry can still reach them.
 */
export async function sendBirthdayWish(
  userId: string,
  options: {
    /** Also allow a wish up to BELATED_WISH_DAYS after the day (admin only). */
    allowBelated?: boolean
    /** Send again even if today's wish already went out (admin only). */
    resend?: boolean
    /** Skip addresses the customer has not confirmed yet. */
    verifiedOnly?: boolean
  } = {},
): Promise<BirthdayWishResult> {
  const today = getLagosDateParts()
  const rows = (await sql`
    SELECT
      id,
      email,
      first_name,
      email_verified,
      TO_CHAR(date_of_birth, 'YYYY-MM-DD') AS dob,
      TO_CHAR(last_birthday_email_sent_at, 'YYYY-MM-DD') AS last_sent_date,
      COALESCE(bookings_count, 0) AS bookings_count
    FROM users
    WHERE id = ${userId}
      AND deleted_at IS NULL
      AND COALESCE(is_active, true) = true
    LIMIT 1
  `) as unknown as Array<
    BirthdayCandidateRow & { email_verified: boolean | null; bookings_count: number | string }
  >
  const row = rows[0]
  if (!row) return { status: 'not_found' }

  const daysAgo = daysSinceBirthday(row.dob, today)
  const isToday = daysAgo === 0
  const isBelated = daysAgo !== null && daysAgo > 0 && daysAgo <= BELATED_WISH_DAYS
  if (!isToday && !(options.allowBelated && isBelated)) return { status: 'not_birthday' }
  if (options.verifiedOnly && row.email_verified !== true) return { status: 'no_email' }

  // Same address and "already sent today" rules as the daily job.
  const { eligible, skippedNoEmail } = evaluateBirthdayRecipients(
    [options.resend ? { ...row, last_sent_date: null } : row],
    today.isoDate,
  )
  if (skippedNoEmail > 0) return { status: 'no_email' }
  const email = (row.email ?? '').trim()
  if (eligible.length === 0) return { status: 'already_sent', email }

  const claimed = await sql`
    UPDATE users
    SET last_birthday_email_sent_at = ${today.isoDate}::date
    WHERE id = ${userId}
      AND (
        ${options.resend === true}::boolean
        OR last_birthday_email_sent_at IS NULL
        OR last_birthday_email_sent_at < ${today.isoDate}::date
      )
    RETURNING id
  `
  if (claimed.length === 0) return { status: 'already_sent', email }

  let delivered = false
  try {
    delivered = await sendBirthdayEmail({
      email,
      firstName: eligible[0].firstName,
      userId: String(row.id),
      dob: row.dob,
      belated: !isToday,
      // The recap only opens on the day itself, and only with visits to show.
      includeRecapLink:
        isToday && (Number(row.bookings_count) > 0 || (await hasPastVisit(String(row.id)))),
    })
  } catch (err) {
    console.error('[birthday-wish] delivery failed', err)
  }
  if (!delivered) {
    await sql`
      UPDATE users
      SET last_birthday_email_sent_at = ${row.last_sent_date}::date
      WHERE id = ${userId}
    `
    return { status: 'failed', email }
  }
  return { status: 'sent', email }
}
