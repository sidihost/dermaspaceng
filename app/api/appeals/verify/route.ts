import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { rateLimit } from '@/lib/redis'
import { ensureAccountAppealsTable } from '@/lib/suspension-appeals-db'
import { isPlaceholderEmail } from '@/lib/auth-onboarding'
import {
  findBlockingAppealForSuspension,
  maskEmail,
  normalizeAppealRole,
  verifyAppealToken,
} from '@/lib/suspension-appeals'

export const dynamic = 'force-dynamic'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

type AppealUserRow = {
  id: string
  email: string | null
  first_name: string | null
  last_name: string | null
  role: string | null
  is_active: boolean
  deleted_at: string | null
}

export async function GET(request: NextRequest) {
  try {
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      request.headers.get('x-real-ip') ||
      'unknown'

    const limit = await rateLimit('appeals:verify', ip, 30, 300)
    if (!limit.ok) {
      return NextResponse.json(
        {
          valid: false,
          code: 'rate_limited',
          error: 'Too many verification attempts. Please wait a few minutes and try again.',
        },
        { status: 429 },
      )
    }

    const token = (request.nextUrl.searchParams.get('token') || '').trim()
    const rawEmailParam = (request.nextUrl.searchParams.get('email') || '').trim().toLowerCase()

    let user: AppealUserRow | null = null
    let suspensionReason: string | null = null
    let fallbackResolvedEmail = ''

    if (token) {
      const verified = verifyAppealToken(token)
      if (!verified.ok) {
        return NextResponse.json(
          {
            valid: false,
            code: verified.code,
            error:
              verified.code === 'expired'
                ? 'This appeal link has expired. Please request a new appeal link from the sign-in screen.'
                : 'This appeal link is invalid. Please return to the sign-in screen and try again.',
          },
          { status: 400 },
        )
      }

      suspensionReason = verified.payload.reason
      fallbackResolvedEmail = verified.payload.email

      const userRows = (await sql`
        SELECT id, email, first_name, last_name, role, COALESCE(is_active, TRUE) AS is_active, deleted_at
        FROM users
        WHERE id = ${verified.payload.userId}
        LIMIT 1
      `) as AppealUserRow[]

      const candidate = userRows[0] ?? null
      if (
        !candidate ||
        candidate.deleted_at !== null ||
        (candidate.email || '').trim().toLowerCase() !== verified.payload.email
      ) {
        return NextResponse.json(
          {
            valid: false,
            code: 'invalid',
            error: 'This appeal link is no longer valid.',
          },
          { status: 400 },
        )
      }
      user = candidate
    } else if (rawEmailParam) {
      if (rawEmailParam.length > 254 || !EMAIL_RE.test(rawEmailParam)) {
        return NextResponse.json(
          {
            valid: false,
            code: 'invalid_email',
            error: 'Invalid account email address.',
          },
          { status: 400 },
        )
      }

      fallbackResolvedEmail = rawEmailParam
      const userRows = (await sql`
        SELECT id, email, first_name, last_name, role, COALESCE(is_active, TRUE) AS is_active, deleted_at
        FROM users
        WHERE LOWER(email) = LOWER(${rawEmailParam})
          AND deleted_at IS NULL
        LIMIT 1
      `) as AppealUserRow[]
      user = userRows[0] ?? null

      if (!user) {
        return NextResponse.json({
          valid: true,
          status: 'eligible',
          email: rawEmailParam,
          maskedEmail: maskEmail(rawEmailParam),
        })
      }
    } else {
      return NextResponse.json(
        {
          valid: false,
          code: 'missing_identifier',
          error: 'An appeal link or account email is required.',
        },
        { status: 400 },
      )
    }

    const resolvedEmail = (user.email || fallbackResolvedEmail || '').trim().toLowerCase()
    const visibleEmail = resolvedEmail && !isPlaceholderEmail(resolvedEmail) ? resolvedEmail : null

    if (user.is_active !== false) {
      return NextResponse.json({
        valid: true,
        status: 'reinstated',
        firstName: user.first_name || null,
        email: visibleEmail,
        maskedEmail: maskEmail(resolvedEmail),
        role: normalizeAppealRole(user.role),
      })
    }

    await ensureAccountAppealsTable()
    const appealRows = (await sql`
      SELECT id, status, created_at
      FROM account_appeals
      WHERE user_id = ${user.id}
      ORDER BY created_at DESC
      LIMIT 10
    `) as Array<{ id: string; status: string; created_at: string }>

    const blocking = findBlockingAppealForSuspension(
      appealRows.map((row) => ({
        id: String(row.id),
        status: String(row.status),
        createdAt: String(row.created_at),
      })),
    )

    if (blocking.blocked) {
      return NextResponse.json({
        valid: true,
        status: blocking.reason === 'pending' ? 'already_pending' : 'already_decided',
        firstName: user.first_name || null,
        email: visibleEmail,
        maskedEmail: maskEmail(resolvedEmail),
        role: normalizeAppealRole(user.role),
        reason: suspensionReason,
        appeal: {
          id: blocking.appeal.id,
          createdAt: blocking.appeal.createdAt,
          status: blocking.appeal.status,
        },
      })
    }

    return NextResponse.json({
      valid: true,
      status: 'eligible',
      firstName: user.first_name || null,
      email: visibleEmail,
      maskedEmail: maskEmail(resolvedEmail),
      role: normalizeAppealRole(user.role),
      reason: suspensionReason,
    })
  } catch (error) {
    console.error('[api/appeals/verify] GET error:', error)
    return NextResponse.json(
      { valid: false, error: 'Could not verify your appeal status right now.' },
      { status: 500 },
    )
  }
}
