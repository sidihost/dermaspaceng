import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { requireAdminOrStaff } from '@/lib/auth'
import { ensureGiftCardSchema } from '@/lib/gift-cards'
import { buildGiftCardVerificationCode } from '@/lib/gift-card-verification'

export const dynamic = 'force-dynamic'

/**
 * Admin gift-card detail API.
 *
 * Powers /admin/gift-cards/[id]. Status updates still go through the
 * existing PUT on /api/admin/gift-cards; this route is read-only.
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await requireAdminOrStaff()
    await ensureGiftCardSchema()
    const { id } = await params
    const trimmedId = (id || '').trim()
    const isValidId =
      /^\d{1,10}$/.test(trimmedId) ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmedId) ||
      /^[a-zA-Z0-9_-]{4,64}$/.test(trimmedId)
    if (!isValidId) {
      return NextResponse.json({ error: 'Invalid gift card ID' }, { status: 400 })
    }
    const rows = (await sql`
      SELECT
        gcr.*,
        u.first_name AS assigned_first_name,
        u.last_name AS assigned_last_name,
        u.avatar_url AS assigned_avatar_url,
        u.role AS assigned_role,
        u.gender AS assigned_gender,
        su.avatar_url AS sender_avatar_url,
        su.role AS sender_role,
        su.gender AS sender_gender,
        ru.avatar_url AS recipient_avatar_url,
        ru.role AS recipient_role,
        ru.gender AS recipient_gender,
        NULLIF(TRIM(CONCAT(ub.first_name, ' ', ub.last_name)), '') AS used_by_name
      FROM gift_card_requests gcr
      LEFT JOIN users u ON CAST(u.id AS TEXT) = CAST(gcr.assigned_to AS TEXT)
      LEFT JOIN users ub ON CAST(ub.id AS TEXT) = CAST(gcr.used_by AS TEXT)
      LEFT JOIN LATERAL (
        SELECT avatar_url, role, gender
        FROM users
        WHERE (gcr.user_id IS NOT NULL AND CAST(id AS TEXT) = CAST(gcr.user_id AS TEXT))
           OR (gcr.sender_email IS NOT NULL AND TRIM(LOWER(email)) = TRIM(LOWER(gcr.sender_email)))
        ORDER BY
          CASE WHEN gcr.user_id IS NOT NULL AND CAST(id AS TEXT) = CAST(gcr.user_id AS TEXT) THEN 0 ELSE 1 END,
          CASE WHEN avatar_url IS NOT NULL AND TRIM(avatar_url) <> '' THEN 0 ELSE 1 END
        LIMIT 1
      ) su ON TRUE
      LEFT JOIN LATERAL (
        SELECT avatar_url, role, gender
        FROM users
        WHERE gcr.recipient_email IS NOT NULL
          AND TRIM(LOWER(email)) = TRIM(LOWER(gcr.recipient_email))
        ORDER BY
          CASE WHEN avatar_url IS NOT NULL AND TRIM(avatar_url) <> '' THEN 0 ELSE 1 END
        LIMIT 1
      ) ru ON TRUE
      WHERE gcr.id::text = ${trimmedId}
      LIMIT 1
    `) as Array<Record<string, unknown>>
    if (rows.length === 0) {
      return NextResponse.json({ error: 'Gift card request not found' }, { status: 404 })
    }
    let verificationCode: string | null = null
    try {
      verificationCode = buildGiftCardVerificationCode(rows[0].id as number | string)
    } catch (err) {
      console.warn('[admin/gift-cards/id] verification_code skipped:', err instanceof Error ? err.message : err)
    }
    return NextResponse.json({
      request: {
        ...rows[0],
        amount: Number(rows[0].amount ?? 0),
        verification_code: verificationCode,
      },
    })
  } catch (error) {
    console.error('Get gift-card detail error:', error)
    const message = error instanceof Error ? error.message : 'Failed to fetch gift card'
    const lower = message.toLowerCase()
    const status = lower.includes('forbidden') || lower.includes('admin')
      ? 403
      : lower.includes('unauthorized')
        ? 401
        : 500
    return NextResponse.json({ error: message }, { status })
  }
}
