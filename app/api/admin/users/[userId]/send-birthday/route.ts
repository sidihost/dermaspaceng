import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { requireAdmin } from '@/lib/auth'
import { isPlaceholderEmail } from '@/lib/auth-onboarding'
import { sendBirthdayEmail } from '@/lib/email'
import { logStaffActivity } from '@/lib/activity-log'
import { getLagosDateParts, normalizeSentDate } from '@/lib/birthday-cron'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/users/[userId]/send-birthday
 *
 * Lets an admin manually send the Dermaspace birthday email (flyer + wish +
 * optional Glow Year recap link for members with booking history) to a user.
 * Useful when a customer signs up on their birthday after the 12:05 AM
 * Africa/Lagos cron run, or when an admin wants to resend a missed wish.
 *
 * Updates `users.last_birthday_email_sent_at` to today (Africa/Lagos) so the
 * daily cron stays idempotent and won't double-send the same day.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const admin = await requireAdmin()
    const { userId } = await params
    if (!userId) {
      return NextResponse.json({ error: 'Missing userId' }, { status: 400 })
    }

    const body = (await request.json().catch(() => ({}))) as {
      force?: boolean
    }
    const force = body?.force === true

    const rows = (await sql`
      SELECT
        id,
        email,
        first_name,
        last_name,
        TO_CHAR(date_of_birth, 'YYYY-MM-DD') AS dob,
        CASE
          WHEN last_birthday_email_sent_at IS NOT NULL
          THEN TO_CHAR(last_birthday_email_sent_at::date, 'YYYY-MM-DD')
          ELSE NULL
        END AS last_sent_date,
        COALESCE(bookings_count, 0) AS bookings_count
      FROM users
      WHERE id = ${userId}
        AND deleted_at IS NULL
      LIMIT 1
    `) as Array<{
      id: string
      email: string | null
      first_name: string | null
      last_name: string | null
      dob: string | null
      last_sent_date: string | null
      bookings_count: number | string | null
    }>

    const target = rows[0]
    if (!target) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const email = (target.email ?? '').trim()
    if (!email || isPlaceholderEmail(email)) {
      return NextResponse.json(
        { error: 'This client does not have a deliverable email address on file.' },
        { status: 400 },
      )
    }

    const lagos = getLagosDateParts()
    const lastSent = normalizeSentDate(target.last_sent_date)
    if (!force && lastSent && lastSent >= lagos.isoDate) {
      return NextResponse.json(
        { error: `A birthday email was already sent to ${email} today (${lagos.isoDate}).` },
        { status: 409 },
      )
    }

    let hasRecapHistory = (Number(target.bookings_count ?? 0) || 0) > 0
    if (!hasRecapHistory) {
      try {
        const histRows = await sql`
          SELECT EXISTS (
            SELECT 1
            FROM bookings
            WHERE user_id = ${target.id}
              AND status IN ('confirmed', 'completed')
          ) AS has_booking
        `
        hasRecapHistory = histRows[0]?.has_booking === true
      } catch {
        hasRecapHistory = false
      }
    }

    const firstName = (target.first_name ?? '').trim() || 'there'
    const ok = await sendBirthdayEmail({
      email,
      firstName,
      userId: String(target.id),
      dob: target.dob,
      includeRecapLink: hasRecapHistory,
    })

    if (!ok) {
      return NextResponse.json(
        { error: 'Could not deliver the birthday email. Please check email settings and try again.' },
        { status: 502 },
      )
    }

    await sql`
      UPDATE users
      SET last_birthday_email_sent_at = ${lagos.isoDate}::date
      WHERE id = ${target.id}
    `

    const recipientName =
      [target.first_name, target.last_name].filter(Boolean).join(' ').trim() ||
      email

    await logStaffActivity({
      staffId: String(admin.id),
      userId: String(target.id),
      actionType: 'email_sent',
      entityType: 'email',
      entityId: String(target.id),
      description: `Manually sent birthday email to ${recipientName}`,
    })

    return NextResponse.json({
      success: true,
      sentTo: email,
      message: `Birthday email sent to ${email}.`,
    })
  } catch (error) {
    console.error('[admin/users/send-birthday] POST error:', error)
    const message = error instanceof Error ? error.message : 'Unknown error'
    if (/unauthorized|forbidden|admin/i.test(message)) {
      return NextResponse.json({ error: 'Admin access required' }, { status: 403 })
    }
    return NextResponse.json(
      { error: 'Failed to send birthday email' },
      { status: 500 },
    )
  }
}
