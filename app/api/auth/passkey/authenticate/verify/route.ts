import { NextResponse, after } from 'next/server'
import { headers } from 'next/headers'
import { verifyPasskeyAuth } from '@/lib/passkey'
import { sql } from '@/lib/db'
import { checkNewDevice, createSession } from '@/lib/auth'
import { sendNewDeviceAlert } from '@/lib/email'
import { appendAuditEvent } from '@/lib/auth-audit'
import { isPlaceholderEmail, shouldRequireProfileCompletion } from '@/lib/auth-onboarding'
import jwt from 'jsonwebtoken'
import { getSigningSecret } from '@/lib/server-secrets'
import { extractClientIpFromHeaders, resolveLoginLocation } from '@/lib/geolocation'
import { applyAuthUidCookie } from '@/lib/auth-cache-cookie'
import { getAuthCookieOptions } from '@/lib/cookie-options'
import { createAppealToken } from '@/lib/suspension-appeals'

const { sign } = jwt
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { email, credential, challengeId } = body

    if (!credential) {
      return NextResponse.json({ error: 'Credential is required' }, { status: 400 })
    }

    if (!challengeId) {
      return NextResponse.json({ error: 'Challenge ID is required' }, { status: 400 })
    }

    // Use the challengeId directly - it was stored during options generation
    // For discoverable credentials, this is a UUID; for email-based, it might be the user ID
    let result = await verifyPasskeyAuth(challengeId, credential)

    // If verification failed and we have email/username, try to find user and verify with their passkey
    if (!result.success && email) {
      const identifier = String(email).trim()
      const users = identifier.includes('@')
        ? await sql`SELECT id FROM users WHERE LOWER(email) = LOWER(${identifier}) LIMIT 1`
        : await sql`SELECT id FROM users WHERE LOWER(username) = LOWER(${identifier}) LIMIT 1`

      if (users.length > 0) {
        const userId = String(users[0].id)
        const credentials = await sql`
          SELECT id FROM passkey_credentials WHERE user_id = ${userId} LIMIT 1
        `
        if (credentials.length > 0) {
          result = await verifyPasskeyAuth(userId, credential)
        }
      }
    }

    if (!result.success || !result.userId) {
      return NextResponse.json({ error: result.error || 'Authentication failed' }, { status: 401 })
    }

    // Get user details using SELECT * so missing optional columns never crash passkey login
    const userResult = await sql`
      SELECT * FROM users 
      WHERE id = ${result.userId}
      LIMIT 1
    `

    if (userResult.length === 0) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 })
    }

    const user = userResult[0] as Record<string, unknown>
    const userId = String(user.id)
    const userEmail = String(user.email || '')
    const userRole =
      user.role === 'admin' || user.role === 'staff' || user.role === 'user'
        ? user.role
        : 'user'

    if (user.is_active === false) {
      let appealToken: string | undefined
      try {
        if (userEmail) {
          appealToken = createAppealToken({
            userId,
            email: userEmail,
            role: userRole,
          })
        }
      } catch (tokenErr) {
        console.error('[passkey-auth] failed to create appeal token:', tokenErr)
      }
      return NextResponse.json(
        {
          error: 'Your account has been suspended. Please contact support.',
          appealToken,
          suspendedEmail: userEmail && !isPlaceholderEmail(userEmail) ? userEmail : undefined,
        },
        { status: 403 },
      )
    }

    // Check if 2FA is required (guard UUID cast and missing 2FA table)
    let has2FA = false
    if (UUID_RE.test(userId)) {
      try {
        const twoFAResult = await sql`
          SELECT totp_enabled FROM user_2fa_settings 
          WHERE user_id = ${userId}::uuid AND totp_enabled = true
          LIMIT 1
        `
        has2FA = twoFAResult.length > 0
      } catch (twoFAErr) {
        console.warn('[passkey-auth] 2FA settings lookup skipped:', twoFAErr)
      }
    }

    if (has2FA) {
      // Return partial auth token for 2FA verification
      const partialToken = sign(
        { userId, email: userEmail, requires2FA: true },
        getSigningSecret('2fa-partial'),
        { algorithm: 'HS256', expiresIn: '5m' }
      )

      return NextResponse.json({
        requires2FA: true,
        partialToken,
        message: 'Please complete 2FA verification'
      })
    }

    // Get device info and IP
    const headersList = await headers()
    const userAgent = headersList.get('user-agent') || 'Unknown device'
    const ipAddress = extractClientIpFromHeaders(headersList) || 'Unknown'

    const isNewDevice = await checkNewDevice(userId, userAgent)

    // Create session using the same pattern as regular signin
    const sessionId = await createSession(userId, userAgent, ipAddress)

    if (isNewDevice && userEmail && !isPlaceholderEmail(userEmail)) {
      const alertEmail = userEmail
      const alertFirstName = String(user.first_name || '')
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
          console.error('New-device alert failed (passkey):', alertErr)
        }
      })
    }

    try {
      await appendAuditEvent({
        eventType: 'signin',
        userId,
        ipAddress,
        userAgent,
        eventData: { method: 'passkey', newDevice: isNewDevice },
      })
    } catch (auditErr) {
      console.error('passkey signin audit append failed:', auditErr)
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
          firstName: String(user.first_name || ''),
          lastName: String(user.last_name || ''),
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
    console.error('Error verifying authentication:', error)
    return NextResponse.json({ error: 'Failed to verify authentication' }, { status: 500 })
  }
}
