import { NextRequest, NextResponse, after } from 'next/server'
import { query } from '@/lib/db'
import { checkNewDevice, createSession } from '@/lib/auth'
import { sendNewDeviceAlert, sendWelcomeEmail } from '@/lib/email'
import { appendAuditEvent } from '@/lib/auth-audit'
import { v4 as uuidv4 } from 'uuid'
import { delKey, getJson, invalidateUserMe } from '@/lib/redis'
import { isPlaceholderEmail, resolvePostAuthRedirect } from '@/lib/auth-onboarding'
import { withStaySignedInPrompt } from '@/lib/stay-signed-in'
import { getAppOrigin } from '@/lib/x-oauth'
import { extractClientIpFromHeaders, resolveLoginLocation } from '@/lib/geolocation'
import { applyAuthUidCookie } from '@/lib/auth-cache-cookie'
import { getAuthCookieOptions } from '@/lib/cookie-options'
import { invalidateAfterSignup } from '@/lib/stats-cache'
import { notifyAdminAlert } from '@/lib/admin-alerts'
import { createAppealToken } from '@/lib/suspension-appeals'
import { buildSuspendedSignInPath } from '@/lib/suspension-appeal-constants'

interface GoogleTokenResponse {
  access_token: string
  id_token: string
  expires_in: number
  token_type: string
}

interface GoogleUserInfo {
  id: string
  email: string
  verified_email: boolean
  name: string
  given_name: string
  family_name: string
  picture: string
}

interface StoredOAuthState {
  state?: string
  redirectTo?: string
}

const SESSION_MAX_AGE = 60 * 60 * 24 * 30

export async function GET(request: NextRequest) {
  const appOrigin = getAppOrigin(request)
  const searchParams = request.nextUrl.searchParams
  const code = searchParams.get('code')
  const returnedState = searchParams.get('state')
  const error = searchParams.get('error')

  const clearStateCookie = (res: NextResponse) => {
    res.cookies.set(
      'google_oauth_state',
      '',
      getAuthCookieOptions({ maxAge: 0, expires: new Date(0) }, request),
    )
    res.headers.set('Cache-Control', 'no-store')
    return res
  }

  if (error) {
    return clearStateCookie(
      NextResponse.redirect(`${appOrigin}/signin?error=google_auth_failed`),
    )
  }

  if (!code) {
    return clearStateCookie(
      NextResponse.redirect(`${appOrigin}/signin?error=no_code`),
    )
  }

  let cookieStateObj: StoredOAuthState | null = null
  const rawStateCookie = request.cookies.get('google_oauth_state')?.value
  if (rawStateCookie) {
    try {
      cookieStateObj = JSON.parse(rawStateCookie) as StoredOAuthState
    } catch {
      cookieStateObj = { state: rawStateCookie }
    }
  }

  let serverState: StoredOAuthState | null = null
  if (returnedState) {
    serverState = await getJson<StoredOAuthState>(`google_oauth:${returnedState}`).catch(
      () => null,
    )
    if (serverState) {
      await delKey(`google_oauth:${returnedState}`).catch(() => {})
    }
  }

  if (cookieStateObj?.state && returnedState !== cookieStateObj.state) {
    return clearStateCookie(
      NextResponse.redirect(`${appOrigin}/signin?error=state_mismatch`),
    )
  }

  const savedRedirect = cookieStateObj?.redirectTo ?? serverState?.redirectTo

  try {
    // Exchange code for tokens
    const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: `${appOrigin}/api/auth/google/callback`,
        grant_type: 'authorization_code',
      }),
    })

    if (!tokenResponse.ok) {
      return clearStateCookie(
        NextResponse.redirect(`${appOrigin}/signin?error=token_exchange_failed`),
      )
    }

    const tokens: GoogleTokenResponse = await tokenResponse.json()

    // Get user info from Google
    const userInfoResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    })

    if (!userInfoResponse.ok) {
      return clearStateCookie(
        NextResponse.redirect(`${appOrigin}/signin?error=user_info_failed`),
      )
    }

    const googleUser: GoogleUserInfo = await userInfoResponse.json()

    if (googleUser.verified_email === false || !googleUser.email) {
      return clearStateCookie(
        NextResponse.redirect(`${appOrigin}/signin?error=user_info_failed`),
      )
    }

    const normalizedGoogleEmail = googleUser.email.trim().toLowerCase()

    // Check if user exists by google_id or email (case-insensitive, schema-safe SELECT *)
    const existingUserResult = await query<Record<string, unknown>>(
      `SELECT *
       FROM users
       WHERE google_id = $1 OR LOWER(email) = LOWER($2)
       LIMIT 1`,
      [googleUser.id, normalizedGoogleEmail]
    )

    let userId: string
    let profileComplete = false
    let userRole = 'user'
    let userEmail: string = normalizedGoogleEmail
    let userFirstName: string = googleUser.given_name || googleUser.name || 'there'

    if (existingUserResult.rows.length > 0) {
      const existingUser = existingUserResult.rows[0]

      // Strict false check so legacy rows with NULL is_active are not falsely treated as suspended
      if (existingUser.is_active === false) {
        const suspendedEmail = String(existingUser.email || normalizedGoogleEmail)
          .trim()
          .toLowerCase()
        let appealToken: string | null = null
        try {
          if (suspendedEmail) {
            appealToken = createAppealToken({
              userId: String(existingUser.id),
              email: suspendedEmail,
              role: typeof existingUser.role === 'string' ? existingUser.role : 'user',
            })
          }
        } catch (tokenErr) {
          console.error('[google-auth] failed to create appeal token:', tokenErr)
        }
        return clearStateCookie(
          NextResponse.redirect(
            `${appOrigin}${buildSuspendedSignInPath({ token: appealToken, email: suspendedEmail })}`,
          ),
        )
      }

      userId = String(existingUser.id)
      profileComplete = existingUser.profile_complete === true
      userRole = typeof existingUser.role === 'string' && existingUser.role ? existingUser.role : 'user'
      userEmail = typeof existingUser.email === 'string' && existingUser.email ? existingUser.email : normalizedGoogleEmail
      userFirstName =
        typeof existingUser.first_name === 'string' && existingUser.first_name
          ? existingUser.first_name
          : userFirstName

      // Update google_id if user signed up with email but now using Google
      if (!existingUser.google_id) {
        await query(
          `UPDATE users
           SET google_id = $1,
               avatar_url = COALESCE(avatar_url, $2),
               email_verified = true,
               updated_at = NOW()
           WHERE id = $3`,
          [googleUser.id, googleUser.picture || null, userId]
        )
        invalidateUserMe(userId).catch(() => {})
      }
    } else {
      // Create new user with generated UUID
      const newUserId = uuidv4()

      const newUserResult = await query<{ id: string }>(
        `INSERT INTO users (id, email, first_name, last_name, google_id, avatar_url, email_verified, profile_complete, role)
         VALUES ($1, $2, $3, $4, $5, $6, true, false, 'user')
         RETURNING id`,
        [
          newUserId,
          normalizedGoogleEmail,
          googleUser.given_name || '',
          googleUser.family_name || '',
          googleUser.id,
          googleUser.picture || null,
        ]
      )

      userId = String(newUserResult.rows[0]?.id || newUserId)
      profileComplete = false

      await invalidateAfterSignup().catch(() => {})
      await notifyAdminAlert({
        category: 'newUserAlerts',
        customerName: googleUser.given_name || googleUser.name || 'A new client',
        customerEmail: normalizedGoogleEmail,
        title: 'New user registered',
        message: `${googleUser.given_name || googleUser.name || 'A new client'} (${normalizedGoogleEmail}) signed up with Google.`,
        type: 'system',
        referenceType: 'user',
        referenceId: userId,
        actionUrl: `/admin/users/${userId}`,
        roles: ['admin'],
        push: false,
      }).catch(() => {})

      try {
        await sendWelcomeEmail({
          email: normalizedGoogleEmail,
          firstName: googleUser.given_name || googleUser.name || 'there',
        })
      } catch (welcomeErr) {
        console.error('welcome email (google signup) failed:', welcomeErr)
      }
    }

    const userAgent = request.headers.get('user-agent') || 'Unknown device'
    const ipAddress = extractClientIpFromHeaders(request.headers) || 'Unknown'
    const isNewDevice = await checkNewDevice(userId, userAgent)

    // Create session
    const sessionToken = await createSession(userId, userAgent, ipAddress)

    if (isNewDevice && userEmail && !isPlaceholderEmail(userEmail)) {
      const alertEmail = userEmail
      const alertFirstName = userFirstName
      const reqHeaders = request.headers
      after(async () => {
        try {
          const location = await resolveLoginLocation(reqHeaders, ipAddress)
          await sendNewDeviceAlert({
            email: alertEmail,
            firstName: alertFirstName,
            deviceInfo: userAgent,
            ipAddress,
            location,
          })
        } catch (alertErr) {
          console.error('New-device alert failed (google):', alertErr)
        }
      })
    }

    try {
      await appendAuditEvent({
        eventType: 'signin',
        userId,
        ipAddress,
        userAgent,
        eventData: { method: 'google', newDevice: isNewDevice },
      })
    } catch (auditErr) {
      console.error('google signin audit append failed:', auditErr)
    }

    const targetPath = resolvePostAuthRedirect(savedRedirect, {
      role: userRole,
      profileComplete,
      hasSocialAuth: true,
      email: userEmail,
    })

    const redirectResponse = clearStateCookie(
      NextResponse.redirect(`${appOrigin}${withStaySignedInPrompt(targetPath)}`),
    )
    redirectResponse.cookies.set(
      'session_id',
      sessionToken,
      getAuthCookieOptions({ maxAge: SESSION_MAX_AGE }, request),
    )
    applyAuthUidCookie(redirectResponse, userId, request, SESSION_MAX_AGE)
    return redirectResponse
  } catch (err) {
    console.error('Google auth error:', err)
    return clearStateCookie(
      NextResponse.redirect(`${appOrigin}/signin?error=auth_failed`),
    )
  }
}
