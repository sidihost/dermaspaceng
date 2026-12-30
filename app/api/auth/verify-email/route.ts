import { NextResponse, after } from 'next/server'
import { headers } from 'next/headers'
import { sql } from '@/lib/db'
import { sendWelcomeEmail } from '@/lib/email'
import { sendBirthdayWish } from '@/lib/birthday-wish'
import { verifyOtp } from '@/lib/signup-otp'
import { createSession } from '@/lib/auth'
import { appendAuditEvent } from '@/lib/auth-audit'
import { applyAuthUidCookie } from '@/lib/auth-cache-cookie'
import { getAuthCookieOptions } from '@/lib/cookie-options'
import { invalidateAfterSignup } from '@/lib/stats-cache'
import { invalidateUserMe } from '@/lib/redis'
import { shouldRequireProfileCompletion } from '@/lib/auth-onboarding'
import { extractClientIpFromHeaders } from '@/lib/geolocation'
import { recordSignupJourneyEvent } from '@/lib/signup-journey'

// ---------------------------------------------------------------------------
// Email verification — OTP flow.
//
// The signup wizard POSTs { email, code } here. We:
//   1. validate the 6-digit code against the stored OTP (fails closed
//      on missing/expired/too-many-attempts)
//   2. flip `email_verified = true` on the matching user row
//   3. send the welcome email, plus the birthday email when today is their
//      birthday (best-effort, first verification only)
//   4. create a session + set the cookie so the user is logged straight in
//
// The response carries the basic user shape so the client can route to the
// dashboard immediately without a second /api/auth/me round-trip.
// ---------------------------------------------------------------------------
export async function POST(request: Request) {
  const reqIp = extractClientIpFromHeaders(request.headers) || null
  const reqUa = request.headers.get('user-agent') || null

  try {
    const { email, code, attemptId: rawAttemptId } = await request.json()
    const attemptId = typeof rawAttemptId === 'string' ? rawAttemptId : null

    if (!email || !code) {
      return NextResponse.json(
        { error: 'Email and verification code are required' },
        { status: 400 },
      )
    }

    const normalizedEmail = String(email).toLowerCase().trim()

    // ── Verify the OTP ────────────────────────────────────────────
    const result = await verifyOtp(normalizedEmail, String(code).trim())
    if (result.ok === false) {
      const message =
        result.reason === 'expired'
          ? 'This code has expired. Request a new one to continue.'
          : result.reason === 'too_many_attempts'
            ? 'Too many incorrect attempts. Request a new code to continue.'
            : 'That code is incorrect. Please check and try again.'
      void recordSignupJourneyEvent({
        request,
        attemptId,
        email: normalizedEmail,
        step: 'verify_email',
        eventType: 'otp_error',
        errorCode: result.reason,
        errorMessage: message,
        metadata: { reason: result.reason, httpStatus: 400 },
        ipAddress: reqIp,
        userAgent: reqUa,
      })
      return NextResponse.json({ error: message, reason: result.reason }, { status: 400 })
    }

    // Look up the user this email belongs to (case-insensitive & schema-safe SELECT *).
    const candidates = await sql`
      SELECT *
        FROM users
       WHERE LOWER(email) = ${normalizedEmail}
       LIMIT 1
    `
    const user = (candidates[0] as Record<string, unknown> | undefined) ?? null

    if (!user) {
      const msg = 'We could not find an account for this email.'
      void recordSignupJourneyEvent({
        request,
        attemptId,
        email: normalizedEmail,
        step: 'verify_email',
        eventType: 'otp_error',
        errorCode: 'account_not_found',
        errorMessage: msg,
        ipAddress: reqIp,
        userAgent: reqUa,
      })
      return NextResponse.json({ error: msg }, { status: 400 })
    }

    // Guard against a suspended account slipping through to a session.
    if (user.is_active === false) {
      const msg = 'This account has been suspended. Please contact support.'
      void recordSignupJourneyEvent({
        request,
        attemptId,
        userId: String(user.id),
        email: normalizedEmail,
        step: 'verify_email',
        eventType: 'otp_error',
        errorCode: 'account_suspended',
        errorMessage: msg,
        ipAddress: reqIp,
        userAgent: reqUa,
      })
      return NextResponse.json({ error: msg }, { status: 403 })
    }

    const userId = String(user.id)
    const userEmail = String(user.email || normalizedEmail)
    const userFirstName = String(user.first_name || '')
    const userLastName = String(user.last_name || '')
    const userRole =
      user.role === 'admin' || user.role === 'staff' || user.role === 'user'
        ? user.role
        : 'user'
    const wasAlreadyVerified = user.email_verified === true

    // Flip verification + clear the legacy link token. Idempotent — a
    // re-verify is harmless.
    await sql`
      UPDATE users
         SET email_verified = true, verification_token = null
       WHERE id = ${userId}
    `
    await invalidateUserMe(userId).catch(() => {})

    // Welcome email — best-effort, only on the FIRST verification so a
    // re-submitted code doesn't spam a duplicate.
    if (!wasAlreadyVerified) {
      await invalidateAfterSignup().catch(() => {})
      try {
        await sendWelcomeEmail({
          email: userEmail,
          firstName: userFirstName,
        })
      } catch (welcomeErr) {
        console.error('welcome email failed:', welcomeErr)
      }
      // Joined on their birthday? The daily job ran at 12:05 AM, before this
      // account existed, so their birthday email goes out now instead.
      after(() =>
        sendBirthdayWish(userId).catch((err) =>
          console.error('signup birthday email failed:', err),
        ),
      )
    }

    // ── Auto-login: create a session + set the cookie ─────────────
    const headersList = await headers()
    const userAgent = headersList.get('user-agent') || 'Unknown device'
    const ipAddress = extractClientIpFromHeaders(headersList) || 'Unknown'

    const sessionId = await createSession(userId, userAgent, ipAddress)

    void recordSignupJourneyEvent({
      request,
      attemptId,
      userId,
      email: userEmail,
      fullName: [userFirstName, userLastName].filter(Boolean).join(' ') || null,
      step: 'completed',
      eventType: 'signup_completed',
      metadata: { method: 'email_otp' },
      ipAddress: ipAddress !== 'Unknown' ? ipAddress : reqIp,
      userAgent,
    })

    // Security audit — record the verified signup as a sign-in event so
    // the tamper-evident chain captures the auto-login. Best-effort.
    try {
      await appendAuditEvent({
        eventType: 'signin',
        userId,
        ipAddress,
        userAgent,
        eventData: { method: 'email_otp_signup', newDevice: true },
      })
    } catch (auditErr) {
      console.error('verify-email audit append failed:', auditErr)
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
          emailVerified: true,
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
    console.error('Email verification error:', error)
    return NextResponse.json(
      { error: 'Failed to verify email' },
      { status: 500 },
    )
  }
}
