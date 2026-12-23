import { NextRequest, NextResponse } from 'next/server'
import { isDatabaseConfigured, sql } from '@/lib/db'
import { requireAdminOrStaff } from '@/lib/auth'
import {
  backfillMissingGiftCardRequestsFromTransactions,
  deliverGiftCardToRecipient,
  ensureGiftCardSchema,
} from '@/lib/gift-cards'
import { reconcilePendingGiftCardTransactions } from '@/lib/reconcile-payments'
import { buildGiftCardVerificationCode, formatGiftCardUsedAt } from '@/lib/gift-card-verification'
import { invalidateAfterQueueWrite } from '@/lib/stats-cache'
import { query } from '@/lib/db'
import { requireSameOrigin } from '@/lib/api-guard'
import { getLocation } from '@/lib/booking'
import {
  giftCardUseRefusal,
  markGiftCardUsed,
  readGiftCardUse,
  undoGiftCardUse,
} from '@/lib/gift-card-redemption'

export const dynamic = 'force-dynamic'

function authErrorStatus(error: unknown): number {
  const message = error instanceof Error ? error.message.toLowerCase() : ''
  if (message.includes('forbidden')) return 403
  if (message.includes('unauthorized')) return 401
  return 500
}

function safeBuildVerificationCode(id: number | string): string | null {
  try {
    return buildGiftCardVerificationCode(id)
  } catch (err) {
    console.warn('[admin/gift-cards] verification_code skipped (signing secret unavailable):', err instanceof Error ? err.message : err)
    return null
  }
}

function normalizeGiftCardRequestId(rawId: unknown): string | null {
  if (typeof rawId === 'number') {
    return Number.isInteger(rawId) && rawId > 0 ? String(rawId) : null
  }
  if (typeof rawId !== 'string') return null
  const trimmed = rawId.trim()
  if (/^\d{1,10}$/.test(trimmed)) {
    return Number(trimmed) > 0 ? String(Number(trimmed)) : null
  }
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(trimmed)) {
    return trimmed
  }
  if (/^[a-zA-Z0-9_-]{4,64}$/.test(trimmed)) {
    return trimmed
  }
  return null
}

export async function GET(request: NextRequest) {
  try {
    await requireAdminOrStaff()
    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        { error: 'Database is not configured. Please check DATABASE_URL.' },
        { status: 503 },
      )
    }
    await ensureGiftCardSchema()
    await reconcilePendingGiftCardTransactions({ limit: 5 }).catch((err) => {
      console.warn('[admin/gift-cards] reconcile skipped:', err)
    })
    await backfillMissingGiftCardRequestsFromTransactions().catch((err) => {
      console.warn('[admin/gift-cards] backfill skipped:', err)
    })

    const searchParams = request.nextUrl.searchParams
    const status = (searchParams.get('status') || '').trim()
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1)
    const limit = Math.max(1, Math.min(100, parseInt(searchParams.get('limit') || '20', 10) || 20))
    const offset = (page - 1) * limit

    const requests = (await sql`
      SELECT
        gcr.*,
        u.first_name AS assigned_first_name,
        u.last_name AS assigned_last_name,
        NULLIF(TRIM(CONCAT(ub.first_name, ' ', ub.last_name)), '') AS used_by_name
      FROM gift_card_requests gcr
      LEFT JOIN users u ON CAST(u.id AS TEXT) = CAST(gcr.assigned_to AS TEXT)
      LEFT JOIN users ub ON CAST(ub.id AS TEXT) = CAST(gcr.used_by AS TEXT)
      WHERE (${status} = '' OR COALESCE(gcr.status, 'pending') = ${status || 'pending'})
      ORDER BY gcr.created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `) as Array<Record<string, unknown>>

    const countResult = (await sql`
      SELECT COUNT(*) AS total FROM gift_card_requests
      WHERE (${status} = '' OR COALESCE(status, 'pending') = ${status || 'pending'})
    `) as Array<{ total?: string | number }>

    const statusCounts = (await sql`
      SELECT
        COALESCE(status, 'pending') AS status,
        COUNT(*) AS count
      FROM gift_card_requests
      GROUP BY COALESCE(status, 'pending')
    `) as Array<{ status: string | null; count: string | number }>

    const total = Number(countResult[0]?.total ?? 0)
    const enrichedRequests = requests.map((row) => ({
      ...row,
      amount: Number(row.amount ?? 0),
      verification_code: safeBuildVerificationCode(row.id as number | string),
    }))

    return NextResponse.json({
      requests: enrichedRequests,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      statusCounts: statusCounts.reduce((acc, row) => {
        acc[row.status || 'pending'] = Number(row.count ?? 0)
        return acc
      }, {} as Record<string, number>),
    })
  } catch (error) {
    console.error('Get gift cards error:', error)
    const status = authErrorStatus(error)
    return NextResponse.json(
      { error: status !== 500 && error instanceof Error ? error.message : 'Failed to fetch gift card requests' },
      { status },
    )
  }
}

/** Branch name for a booking location id; null when none was picked or it cannot be read. */
async function resolveUseLocation(value: unknown): Promise<string | null | 'invalid'> {
  if (value == null || value === '') return null
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,64}$/.test(value.trim())) return 'invalid'
  try {
    const location = await getLocation(value.trim())
    return location ? location.name : 'invalid'
  } catch (err) {
    console.warn('[admin/gift-cards] location lookup skipped:', err instanceof Error ? err.message : err)
    return null
  }
}

export async function PUT(request: NextRequest) {
  try {
    const crossSite = requireSameOrigin(request)
    if (crossSite) return crossSite
    const user = await requireAdminOrStaff()
    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        { error: 'Database is not configured. Please check DATABASE_URL.' },
        { status: 503 },
      )
    }
    await ensureGiftCardSchema()

    const { requestId, action, value, notes } = await request.json()

    if (!requestId || !action) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 },
      )
    }

    const normalizedId = normalizeGiftCardRequestId(requestId)
    if (!normalizedId) {
      return NextResponse.json(
        { error: 'Invalid gift card request ID' },
        { status: 400 },
      )
    }

    let recipientEmailSent = false

    switch (action) {
      case 'update_status': {
        if (!['pending', 'processing', 'approved', 'rejected', 'completed'].includes(value)) {
          return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
        }
        // A used card stays approved or completed; undo the use first.
        const updated = (await sql`
          UPDATE gift_card_requests
          SET status = ${value}, updated_at = NOW()
          WHERE id::text = ${normalizedId}
            AND (used_at IS NULL OR ${value} IN ('approved', 'completed'))
          RETURNING id, delivery_method, recipient_notified_at
        `) as Array<{
          id: number | string
          delivery_method: string | null
          recipient_notified_at: string | null
        }>
        if (updated.length === 0) {
          const existing = await readGiftCardUse(query, normalizedId)
          if (existing?.used_at) {
            return NextResponse.json(
              { error: 'This gift card has already been used. Undo the use before changing its status.' },
              { status: 409 },
            )
          }
          return NextResponse.json({ error: 'Gift card request not found' }, { status: 404 })
        }
        await sql`
          INSERT INTO activity_log (staff_id, action_type, entity_type, entity_id, description)
          VALUES (${user.id}, 'gift_card_status_changed', 'gift_card', ${normalizedId}, ${`Status changed to ${value}`})
        `.catch(() => {})

        if (
          (value === 'approved' || value === 'completed') &&
          !updated[0].recipient_notified_at &&
          String(updated[0].delivery_method || 'email').toLowerCase() !== 'download'
        ) {
          const delivery = await deliverGiftCardToRecipient(normalizedId)
          recipientEmailSent = delivery.sent
        }
        break
      }

      case 'assign': {
        await sql`
          UPDATE gift_card_requests
          SET assigned_to = ${value != null ? String(value) : null}, updated_at = NOW()
          WHERE id::text = ${normalizedId}
        `
        await sql`
          INSERT INTO activity_log (staff_id, action_type, entity_type, entity_id, description)
          VALUES (${user.id}, 'gift_card_assigned', 'gift_card', ${normalizedId}, 'Gift card request assigned')
        `.catch(() => {})
        break
      }

      case 'add_notes': {
        await sql`
          UPDATE gift_card_requests
          SET notes = ${notes ?? null}, updated_at = NOW()
          WHERE id::text = ${normalizedId}
        `
        break
      }

      case 'send_to_recipient': {
        const current = await readGiftCardUse(query, normalizedId)
        if (current?.used_at) {
          return NextResponse.json(
            { error: 'This gift card has already been used, so it was not sent again.' },
            { status: 409 },
          )
        }
        const delivery = await deliverGiftCardToRecipient(normalizedId, { force: true })
        if (!delivery.record) {
          return NextResponse.json({ error: 'Gift card request not found' }, { status: 404 })
        }
        if (!delivery.record.recipient_email || !delivery.record.recipient_email.includes('@')) {
          return NextResponse.json(
            { error: 'Recipient does not have a valid email address' },
            { status: 400 },
          )
        }
        if (!delivery.sent) {
          return NextResponse.json(
            { error: 'Could not send recipient email. Please verify email configuration and try again.' },
            { status: 502 },
          )
        }
        recipientEmailSent = true
        await sql`
          INSERT INTO activity_log (staff_id, action_type, entity_type, entity_id, description)
          VALUES (${user.id}, 'gift_card_sent_to_recipient', 'gift_card', ${normalizedId}, ${`Gift card emailed to ${delivery.record.recipient_email}`})
        `.catch(() => {})
        break
      }

      case 'mark_used': {
        const location = await resolveUseLocation(value)
        if (location === 'invalid') {
          return NextResponse.json({ error: 'Choose a branch from the list.' }, { status: 400 })
        }
        const result = await markGiftCardUsed(query, { id: normalizedId, userId: String(user.id), location })
        if (!result.ok) {
          const refusal = giftCardUseRefusal(result.reason ?? 'not_found')
          return NextResponse.json({ error: refusal.error, use: result.card }, { status: refusal.status })
        }
        await sql`
          INSERT INTO activity_log (staff_id, action_type, entity_type, entity_id, description)
          VALUES (${user.id}, 'gift_card_marked_used', 'gift_card', ${normalizedId}, ${`Gift card marked as used${location ? ` at ${location}` : ''}`})
        `.catch(() => {})
        break
      }

      case 'undo_used': {
        if (user.role !== 'admin') {
          return NextResponse.json({ error: 'Only an admin can undo a use.' }, { status: 403 })
        }
        const result = await undoGiftCardUse(query, { id: normalizedId })
        if (!result.ok) {
          const refusal = giftCardUseRefusal(result.reason ?? 'not_found')
          return NextResponse.json({ error: refusal.error }, { status: refusal.status })
        }
        const prev = result.previous
        await sql`
          INSERT INTO activity_log (staff_id, action_type, entity_type, entity_id, description)
          VALUES (${user.id}, 'gift_card_use_undone', 'gift_card', ${normalizedId}, ${`Use undone (was marked used ${prev.used_at ? `${formatGiftCardUsedAt(prev.used_at)} WAT` : ''} by user ${prev.used_by ?? 'unknown'}${prev.used_location ? ` at ${prev.used_location}` : ''})`})
        `.catch(() => {})
        break
      }

      default:
        return NextResponse.json({ error: 'Invalid action' }, { status: 400 })
    }

    invalidateAfterQueueWrite().catch(() => {})

    const refreshed = (await sql`
      SELECT
        gcr.*,
        u.first_name AS assigned_first_name,
        u.last_name AS assigned_last_name,
        NULLIF(TRIM(CONCAT(ub.first_name, ' ', ub.last_name)), '') AS used_by_name
      FROM gift_card_requests gcr
      LEFT JOIN users u ON CAST(u.id AS TEXT) = CAST(gcr.assigned_to AS TEXT)
      LEFT JOIN users ub ON CAST(ub.id AS TEXT) = CAST(gcr.used_by AS TEXT)
      WHERE gcr.id::text = ${normalizedId}
      LIMIT 1
    `) as Array<Record<string, unknown>>

    const refreshedRow = refreshed[0]
      ? {
          ...refreshed[0],
          amount: Number(refreshed[0].amount ?? 0),
          verification_code: safeBuildVerificationCode(refreshed[0].id as number | string),
        }
      : null

    return NextResponse.json({
      success: true,
      request: refreshedRow,
      recipientEmailSent,
    })
  } catch (error) {
    console.error('Update gift card error:', error)
    const status = authErrorStatus(error)
    return NextResponse.json(
      { error: status !== 500 && error instanceof Error ? error.message : 'Failed to update gift card request' },
      { status },
    )
  }
}
