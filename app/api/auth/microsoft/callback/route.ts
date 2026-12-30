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

interface MicrosoftTokenResponse {
  access_token: string
  id_token: string
  refresh_token?: string
  expires_in: number
  token_type: string
  scope: string
}

// Shape returned by Microsoft Graph /me. We treat `id` as the stable
// identifier, and fall back across the various name/email fields
// Microsoft populates depending on whether the account is personal
// (Outlook/Hotmail) or Azure AD work/school.
interface MicrosoftUserInfo {
  id: string
  displayName?: string | null
  givenName?: string | null
  surname?: string | null
  mail?: string | null
  userPrincipalName?: string | null
  // not part of /me — we patch it on after fetching the photo blob
  picture?: string | null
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
  const errorDescription = searchParams.get('error_description')

  const clearStateCookie = (res: NextResponse) => {
    res.cookies.set(
      'ms_oauth_state',
      '',
      getAuthCookieOptions({ maxAge: 0, expires: new Date(0) }, request),
    )
    res.headers.set('Cache-Control', 'no-store')
    return res
  }

  if (error) {
    const detail = errorDescription ? `&detail=${encodeURIComponent(errorDescription)}` : ''
    return clearStateCookie(
      NextResponse.redirect(
        `${appOrigin}/signin?error=microsoft_auth_failed${detail}`,
      ),
    )
  }

  if (!code) {
    return clearStateCookie(
      NextResponse.redirect(`${appOrigin}/signin?error=no_code`),
    )
  }

  let cookieStateObj: StoredOAuthState | null = null
  const rawStateCookie = request.cookies.get('ms_oauth_state')?.value
  if (rawStateCookie) {
    try {
      cookieStateObj = JSON.parse(rawStateCookie) as StoredOAuthState
    } catch {
      cookieStateObj = { state: rawStateCookie }
    }
  }

  let serverState: StoredOAuthState | null = null
  if (returnedState) {
    serverState = await getJson<StoredOAuthState>(`ms_oauth:${returnedState}`).catch(
      () => null,
    )
    if (serverState) {
      await delKey(`ms_oauth:${returnedState}`).catch(() => {})
    }
  }

  if (cookieStateObj?.state && returnedState !== cookieStateObj.state) {
    return clearStateCookie(
      NextResponse.redirect(`${appOrigin}/signin?error=state_mismatch`),
    )
  }

  const savedRedirect = cookieStateObj?.redirectTo ?? serverState?.redirectTo
  const tenant = process.env.MICROSOFT_TENANT_ID || 'common'

  try {
    // Exchange code for tokens
    const tokenResponse = await fetch(
      `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: process.env.MICROSOFT_CLIENT_ID!,
          client_secret: process.env.MICROSOFT_CLIENT_SECRET!,
          redirect_uri: `${appOrigin}/api/auth/microsoft/callback`,
          grant_type: 'authorization_code',
          scope: 'openid profile email User.Read offline_access',
        }),
      }
    )

    if (!tokenResponse.ok) {
      let reason = ''
      let detail = ''
      try {
        const errBody = await tokenResponse.json()
        reason = errBody.error || ''
        detail = errBody.error_description || ''
      } catch {
        /* ignore */
      }
      const qs = new URLSearchParams({ error: 'token_exchange_failed' })
      if (reason) qs.set('reason', reason)
      if (detail) qs.set('detail', detail)
      return clearStateCookie(
        NextResponse.redirect(`${appOrigin}/signin?${qs.toString()}`),
      )
    }

    const tokens: MicrosoftTokenResponse = await tokenResponse.json()

    // Get user info from Microsoft Graph
    const userInfoResponse = await fetch('https://graph.microsoft.com/v1.0/me', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    })

    if (!userInfoResponse.ok) {
      return clearStateCookie(
        NextResponse.redirect(`${appOrigin}/signin?error=user_info_failed`),
      )
    }

    const msUser: MicrosoftUserInfo = await userInfoResponse.json()

    const email = (msUser.mail || msUser.userPrincipalName || '').toLowerCase().trim()
    if (!email) {
      return clearStateCookie(
        NextResponse.redirect(`${appOrigin}/signin?error=user_info_failed`),
      )
    }

    // Best-effort avatar fetch.
    let avatarDataUrl: string | null = null
    try {
      const photoRes = await fetch('https://graph.microsoft.com/v1.0/me/photo/$value', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      })
      if (photoRes.ok) {
        const contentType = photoRes.headers.get('content-type') || 'image/jpeg'
        const buf = Buffer.from(await photoRes.arrayBuffer())
        if (buf.byteLength > 0 && buf.byteLength < 200_000) {
          avatarDataUrl = `data:${contentType};base64,${buf.toString('base64')}`
        }
      }
    } catch {
      /* ignore — avatar is optional */
    }

    // Check if user exists by microsoft_id or email (case-insensitive, schema-safe SELECT *)
    const existingUserResult = await query<Record<string, unknown>>(
      `SELECT *
       FROM users
       WHERE microsoft_id = $1 OR LOWER(email) = LOWER($2)
       LIMIT 1`,
      [msUser.id, email]
    )

    let userId: string
    let profileComplete = false
    let userRole = 'user'
    let userEmail: string = email
    let userFirstName: string = msUser.givenName || msUser.displayName?.split(' ')[0] || 'there'

    if (existingUserResult.rows.length > 0) {
      const existingUser = existingUserResult.rows[0]

      // Strict false check so legacy rows with NULL is_active are not falsely treated as suspended
      if (existingUser.is_active === false) {
        const suspendedEmail = String(existingUser.email || email).trim().toLowerCase()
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
          console.error('[microsoft-auth] failed to create appeal token:', tokenErr)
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
      userEmail = typeof existingUser.email === 'string' && existingUser.email ? existingUser.email : email
      userFirstName =
        typeof existingUser.first_name === 'string' && existingUser.first_name
          ? existingUser.first_name
          : userFirstName

      if (!existingUser.microsoft_id) {
        if (avatarDataUrl) {
          await query(
            `UPDATE users
             SET microsoft_id = $1,
                 avatar_url = COALESCE(avatar_url, $2),
                 email_verified = true,
                 updated_at = NOW()
             WHERE id = $3`,
            [msUser.id, avatarDataUrl, userId]
          )
        } else {
          await query(
            `UPDATE users
             SET microsoft_id = $1, email_verified = true, updated_at = NOW()
             WHERE id = $2`,
            [msUser.id, userId]
          )
        }
        invalidateUserMe(userId).catch(() => {})
      }
    } else {
      // Create new user
      const newUserId = uuidv4()
      const firstName = msUser.givenName || msUser.displayName?.split(' ')[0] || ''
      const lastName = msUser.surname || msUser.displayName?.split(' ').slice(1).join(' ') || ''

      const newUserResult = await query<{ id: string }>(
        `INSERT INTO users (id, email, first_name, last_name, microsoft_id, avatar_url, email_verified, profile_complete, role)
         VALUES ($1, $2, $3, $4, $5, $6, true, false, 'user')
         RETURNING id`,
        [newUserId, email, firstName, lastName, msUser.id, avatarDataUrl]
      )

      userId = String(newUserResult.rows[0]?.id || newUserId)
      profileComplete = false

      await invalidateAfterSignup().catch(() => {})
      await notifyAdminAlert({
        category: 'newUserAlerts',
        customerName: firstName || msUser.displayName || 'A new client',
        customerEmail: email,
        title: 'New user registered',
        message: `${firstName || msUser.displayName || 'A new client'} (${email}) signed up with Microsoft.`,
        type: 'system',
        referenceType: 'user',
        referenceId: userId,
        actionUrl: `/admin/users/${userId}`,
        roles: ['admin'],
        push: false,
      }).catch(() => {})

      try {
        await sendWelcomeEmail({
          email,
          firstName: firstName || msUser.displayName || 'there',
        })
      } catch (welcomeErr) {
        console.error('welcome email (microsoft signup) failed:', welcomeErr)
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
          console.error('New-device alert failed (microsoft):', alertErr)
        }
      })
    }

    try {
      await appendAuditEvent({
        eventType: 'signin',
        userId,
        ipAddress,
        userAgent,
        eventData: { method: 'microsoft', newDevice: isNewDevice },
      })
    } catch (auditErr) {
      console.error('microsoft signin audit append failed:', auditErr)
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
    console.error('Microsoft auth error:', err)
    return clearStateCookie(
      NextResponse.redirect(`${appOrigin}/signin?error=auth_failed`),
    )
  }
}
