import { NextResponse, after } from 'next/server'
import { headers } from 'next/headers'
import { sql } from '@/lib/db'
import { verifyTOTPCode } from '@/lib/totp'
import jwt from 'jsonwebtoken'
import { createSession, checkNewDevice } from '@/lib/auth'
import { sendNewDeviceAlert } from '@/lib/email'
import { appendAuditEvent } from '@/lib/auth-audit'
import { shouldRequireProfileCompletion, isPlaceholderEmail } from '@/lib/auth-onboarding'
import { rateLimit } from '@/lib/redis'
import { getSigningSecret } from '@/lib/server-secrets'
import { extractClientIpFromHeaders, resolveLoginLocation } from '@/lib/geolocation'
import { applyAuthUidCookie } from '@/lib/auth-cache-cookie'
import { getAuthCookieOptions } from '@/lib/cookie-options'

const { verify, TokenExpiredError, JsonWebTokenError } = jwt

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { partialToken, code } = body

    if (!partialToken || !code) {
      return NextResponse.json({ error: 'Token and code are required' }, { status: 400 })
    }

    let decoded: { userId: string; email: string; requires2FA: boolean }
    try {
      decoded = verify(partialToken, getSigningSecret('2fa-partial'), {
        algorithms: ['HS256'],
      }) as typeof decoded
    } catch (err) {
      if (err instanceof TokenExpiredError) {
        return NextResponse.json(
          {
            error: 'Your sign-in session expired. Please sign in again.',
            code: 'SESSION_EXPIRED',
          },
          { status: 401 },
        )
      }
      if (err instanceof JsonWebTokenError) {
        return NextResponse.json(
          {
            error: 'Your sign-in session is no longer valid. Please sign in again.',
            code: 'SESSION_INVALID',
          },
          { status: 401 },
        )
      }
      return NextResponse.json(
        { error: 'Invalid or expired token', code: 'SESSION_INVALID' },
        { status: 401 },
      )
    }

    if (!decoded.requires2FA || typeof decoded.userId !== 'string' || !decoded.userId.trim()) {
      return NextResponse.json({ error: 'Invalid token type' }, { status: 400 })
    }

    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
    const [ipLimit, userLimit] = await Promise.all([
      rateLimit('2fa:login:ip', ip, 30, 300),
      rateLimit('2fa:login:user', decoded.userId, 10, 300),
    ])
    if (!ipLimit.ok || !userLimit.ok) {
      return NextResponse.json(
        {
          error: 'Too many verification attempts. Please wait a few minutes and try again.',
        },
        { status: 429 },
      )
    }

    // Verify the TOTP or backup code
    const isValid = await verifyTOTPCode(decoded.userId, String(code))

    if (!isValid) {
      return NextResponse.json(
        {
          error:
            'That code didn\u2019t match. Check your authenticator app or backup code and try again.',
          code: 'INVALID_CODE',
        },
        { status: 400 },
      )
    }

    // Schema-safe SELECT * so missing optional columns never break 2FA login
    const userResult = await sql`
      SELECT * FROM users WHERE id = ${decoded.userId} LIMIT 1
    `

    if (userResult.length === 0) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const user = userResult[0] as Record<string, unknown>
    if (user.is_active === false) {
      return NextResponse.json(
        { error: 'Your account has been suspended. Please contact support.' },
        { status: 403 },
      )
    }

    const userId = String(user.id)
    const userEmail = String(user.email || '')
    const userFirstName = String(user.first_name || '')
    const userLastName = String(user.last_name || '')
    const userRole =
      user.role === 'admin' || user.role === 'staff' || user.role === 'user'
        ? user.role
        : 'user'

    // Get device info and IP for session creation
    const headersList = await headers()
    const userAgent = headersList.get('user-agent') || 'Unknown device'
    const ipAddress = extractClientIpFromHeaders(headersList) || 'Unknown'

    const isNewDevice = await checkNewDevice(userId, userAgent)
    const sessionId = await createSession(userId, userAgent, ipAddress)

    if (isNewDevice && userEmail && !isPlaceholderEmail(userEmail)) {
      const alertEmail = userEmail
      const alertFirstName = userFirstName
      after(async () => {
        try {
          const location = await resolveLoginLocation(headersList, ipAddress)
          await sendNewDeviceAlert({
            email: alertEmail,
            firstName: alertFirstName,
            deviceInfo: userAgent,
            ipAddress,
            location,
          })
        } catch (alertErr) {
          console.error('New-device alert failed (2FA):', alertErr)
        }
      })
    }

    try {
      await appendAuditEvent({
        eventType: 'signin',
        userId,
        ipAddress,
        userAgent,
        eventData: { method: '2fa', newDevice: isNewDevice },
      })
    } catch (auditErr) {
      console.error('2FA signin audit append failed:', auditErr)
    }

    const needsProfileCompletion = shouldRequireProfileCompletion({
      role: userRole,
      profileComplete: user.profile_complete === true,
      hasSocialAuth: Boolean(user.google_id || user.microsoft_id || user.x_id),
      email: userEmail,
    })

    const response = NextResponse.json(
      {
        success: true,
        user: {
          id: userId,
          email: userEmail,
          firstName: userFirstName,
          lastName: userLastName,
          role: userRole,
          isSuperAdmin: user.is_super_admin === true,
          avatarUrl: typeof user.avatar_url === 'string' ? user.avatar_url : null,
          gender:
            user.gender === 'male' || user.gender === 'female' ? user.gender : null,
          username: typeof user.username === 'string' ? user.username : null,
          needsProfileCompletion,
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
    response.cookies.set(
      'session_id',
      sessionId,
      getAuthCookieOptions({ maxAge: 30 * 24 * 60 * 60 }, request),
    )
    applyAuthUidCookie(response, userId, request)
    return response
  } catch (error) {
    console.error('Error verifying 2FA login:', error)
    return NextResponse.json({ error: 'Failed to verify 2FA' }, { status: 500 })
  }
}
