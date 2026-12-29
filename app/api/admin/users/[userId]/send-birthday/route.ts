import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import { logStaffActivity } from '@/lib/activity-log'
import { BELATED_WISH_DAYS } from '@/lib/birthday-cron'
import { sendBirthdayWish } from '@/lib/birthday-wish'
import { invalidateAdminStats } from '@/lib/stats-cache'

export const dynamic = 'force-dynamic'

/**
 * POST /api/admin/users/[userId]/send-birthday
 *
 * Lets an admin send a customer's birthday email by hand, on the day or up to
 * 30 days after it for one that was missed. It goes through the same sender as
 * the daily job, so nobody gets it twice in a day unless the admin asks for
 * that with `{ "resend": true }`.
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
    const body = (await request.json().catch(() => ({}))) as { resend?: boolean }

    const result = await sendBirthdayWish(userId, {
      allowBelated: true,
      resend: body?.resend === true,
    })

    switch (result.status) {
      case 'not_found':
        return NextResponse.json(
          { error: 'This client is archived, suspended or no longer exists.' },
          { status: 404 },
        )
      case 'no_email':
        return NextResponse.json(
          { error: 'This client does not have a deliverable email address on file.' },
          { status: 400 },
        )
      case 'not_birthday':
        return NextResponse.json(
          {
            error: `This email can go out on the client's birthday, or up to ${BELATED_WISH_DAYS} days after it.`,
          },
          { status: 409 },
        )
      case 'already_sent':
        return NextResponse.json(
          { error: `Today's birthday email already went to ${result.email}.`, alreadySent: true },
          { status: 409 },
        )
      case 'failed':
        return NextResponse.json(
          { error: 'Could not deliver the birthday email. Please check email settings and try again.' },
          { status: 502 },
        )
    }

    // The admin home lists today's birthdays with who was emailed.
    await invalidateAdminStats().catch(() => {})
    await logStaffActivity({
      staffId: String(admin.id),
      userId,
      actionType: 'email_sent',
      entityType: 'email',
      entityId: userId,
      description: `Manually sent birthday email to ${result.email}`,
    })

    return NextResponse.json({
      success: true,
      sentTo: result.email,
      message: `Birthday email sent to ${result.email}.`,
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
