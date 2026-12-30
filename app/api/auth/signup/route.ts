import { randomUUID } from 'crypto'
import { NextResponse } from 'next/server'
import { headers } from 'next/headers'
import { createUser, verifyHCaptcha } from '@/lib/auth'
import { sendSignupOtpEmail } from '@/lib/email'
import { generateOtp, storeOtp } from '@/lib/signup-otp'
import { isFeatureEnabled } from '@/lib/feature-flags'
import { sql } from '@/lib/db'
import { evaluatePassword } from '@/lib/password-strength'
import { isPasswordPwned } from '@/lib/password-breach'
import { appendAuditEvent } from '@/lib/auth-audit'
import { rateLimit } from '@/lib/redis'
import { getCurrentLegalState } from '@/lib/policy-store'
import { invalidateAfterSignup } from '@/lib/stats-cache'
import { notifyAdminAlert } from '@/lib/admin-alerts'
import { recordSignupJourneyEvent } from '@/lib/signup-journey'


export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const userAgent = request.headers.get('user-agent') || null
  let attemptId: string | null = null
  let emailForLog: string | null = null
  let fullNameForLog: string | null = null

  const logSignupError = (errorCode: string, errorMessage: string, httpStatus: number) => {
    void recordSignupJourneyEvent({
      request,
      attemptId,
      email: emailForLog,
      fullName: fullNameForLog,
      step: 'terms',
      eventType: 'submit_error',
      errorCode,
      errorMessage,
      metadata: { httpStatus },
      ipAddress: ip !== 'unknown' ? ip : null,
      userAgent,
    })
  }

  try {
    // Admin kill-switch — when "New account signups" is OFF in
    // /admin/features, every fresh registration request is rejected
    // at the API boundary. Existing users can still sign in; only
    // new account creation is paused. Returns 503 (rather than 403)
    // so the client UI can show a generic "temporarily unavailable"
    // message — the same shape we use for maintenance mode.
    if (!(await isFeatureEnabled('signups'))) {
      const msg = 'New signups are temporarily unavailable. Please check back soon.'
      logSignupError('signups_disabled', msg, 503)
      return NextResponse.json({ error: msg }, { status: 503 })
    }

    // Per-IP signup throttle. Real households can legitimately create
    // a couple of accounts from the same IP, but anything sustained is
    // either fake-account farming or a credential-stuffing reconnaissance
    // attack (probing whether emails are taken). 5 in 10 minutes is the
    // sweet spot — well above the typical "one account per device"
    // pattern, deeply below script-driven creation rates.
    const rl = await rateLimit('signup:ip', ip, 5, 600)
    if (!rl.ok) {
      const msg = 'Too many signups from this network. Please try again later.'
      logSignupError('rate_limited', msg, 429)
      return NextResponse.json({ error: msg }, { status: 429 })
    }

    const body = await request.json()
    const {
      firstName,
      lastName,
      email,
      phone,
      password,
      captchaToken,
      dateOfBirth,
      gender,
      // Legal-pack acceptance flag from the signup wizard step 3.
      // The client posts `acceptedLegalVersion: '2026-04-26'` once
      // the user has tapped "I accept" on the bottom-sheet review.
      // We compare strictly against `CURRENT_LEGAL_VERSION` below
      // — older or future strings are rejected so the audit trail
      // can't be poisoned with values the user never actually saw.
      acceptedLegalVersion,
      optOutMarketing,
      attemptId: rawAttemptId,
    } = body

    attemptId = typeof rawAttemptId === 'string' ? rawAttemptId : null
    emailForLog = typeof email === 'string' ? email.toLowerCase().trim() : null
    fullNameForLog = [firstName, lastName]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .join(' ')
      .trim() || null

    // Validate input
    if (!firstName || !lastName || !email || !password) {
      const msg = 'All fields are required'
      logSignupError('missing_fields', msg, 400)
      return NextResponse.json({ error: msg }, { status: 400 })
    }

    // Legal-pack acceptance is REQUIRED for new email signups. We
    // surface a friendly error if the client somehow forgot it,
    // even though the wizard's step 3 button click is the gate
    // that should make this impossible.
    const { acceptanceVersion } = await getCurrentLegalState()
    if (acceptedLegalVersion !== acceptanceVersion) {
      const msg =
        'Please review and accept our Terms, Privacy Policy and Derma AI Terms to continue.'
      logSignupError('legal_not_accepted', msg, 400)
      return NextResponse.json({ error: msg }, { status: 400 })
    }

    // DOB is optional, but if supplied validate it: must be a real date, not
    // in the future, and the user must be at least 13 (standard COPPA floor).
    let normalizedDob: string | null = null
    if (dateOfBirth && typeof dateOfBirth === 'string' && dateOfBirth.trim() !== '') {
      const d = new Date(dateOfBirth)
      if (Number.isNaN(d.getTime())) {
        const msg = 'Invalid date of birth'
        logSignupError('invalid_dob', msg, 400)
        return NextResponse.json({ error: msg }, { status: 400 })
      }
      const now = new Date()
      if (d > now) {
        const msg = 'Date of birth cannot be in the future'
        logSignupError('dob_future', msg, 400)
        return NextResponse.json({ error: msg }, { status: 400 })
      }
      const thirteenYearsAgo = new Date(now.getFullYear() - 13, now.getMonth(), now.getDate())
      if (d > thirteenYearsAgo) {
        const msg = 'You must be at least 13 years old to sign up'
        logSignupError('underage', msg, 400)
        return NextResponse.json({ error: msg }, { status: 400 })
      }
      normalizedDob = dateOfBirth
    }

    // ── Password strength gate ─────────────────────────────────────
    // Server-side enforcement of the same scoring shown to the user
    // in the strength meter. We refuse to create an account with a
    // "weak" password (score < 2) even if the client allowed it,
    // and feed personal terms (name, email local-part) into the
    // evaluator so passwords like "Mill1234" / "millfasanmi@..."
    // fail before they ever touch bcrypt.
    const personalTerms = [firstName, lastName, String(email || '').split('@')[0]].filter(Boolean)
    const evaluation = evaluatePassword(String(password || ''), personalTerms)
    if (evaluation.score < 2 || evaluation.failedRequirements.length > 0) {
      const msg =
        evaluation.failedRequirements[0] ||
        'Please choose a stronger password (at least Fair strength).'
      logSignupError('weak_password', msg, 400)
      return NextResponse.json(
        {
          error: msg,
          strength: { score: evaluation.score, label: evaluation.label },
        },
        { status: 400 },
      )
    }

    // ── Breach corpus check (HaveIBeenPwned k-anonymity) ──────────
    // Only the first 5 chars of the SHA-1 ever leave the server, and
    // the request is server-side so the user's IP is hidden. Fails
    // open on network errors so a transient outage doesn't block
    // signups — strength scoring already covers the floor.
    const pwned = await isPasswordPwned(String(password || ''))
    if (pwned.pwned && pwned.count >= 100) {
      const msg =
        'This password has appeared in known data breaches. Please choose a different one for your safety.'
      logSignupError('breached_password', msg, 400)
      return NextResponse.json({ error: msg }, { status: 400 })
    }

    // Verify hCaptcha
    if (process.env.HCAPTCHA_SECRET_KEY) {
      const captchaValid = await verifyHCaptcha(captchaToken)
      if (!captchaValid) {
        const msg = 'Captcha verification failed'
        logSignupError('captcha_failed', msg, 400)
        return NextResponse.json({ error: msg }, { status: 400 })
      }
    }

    // Gender is required at signup so we can pick a matching default
    // avatar. Only 'male' / 'female' are accepted — this is purely a
    // personalization signal for the avatar pool and nothing else.
    if (gender !== 'male' && gender !== 'female') {
      const msg = 'Please select your gender so we can personalize your profile.'
      logSignupError('missing_gender', msg, 400)
      return NextResponse.json({ error: msg }, { status: 400 })
    }

    // Create user
    const { user, error } = await createUser({
      email,
      password,
      firstName,
      lastName,
      phone,
      dateOfBirth: normalizedDob,
      gender,
      // Stamp the legal version onto the user row so the dashboard
      // gate is satisfied immediately on first sign-in. We use
      // the *server* constant (not the client value) so a tampered
      // request can never record an unsupported version.
      legalAcceptedVersion: acceptanceVersion,
    })

    if (error || !user) {
      const msg = error || 'Failed to create account'
      logSignupError('account_create_failed', msg, 400)
      return NextResponse.json({ error: msg }, { status: 400 })
    }

    // Bust admin & home stats caches immediately so new-user counts update
    // without waiting for the 60s Redis TTL. Also log an in-app bell item
    // for admins (quiet, no OS push).
    await invalidateAfterSignup().catch(() => {})
    await notifyAdminAlert({
      category: 'newUserAlerts',
      customerName: `${firstName} ${lastName}`.trim(),
      customerEmail: email.toLowerCase(),
      title: 'New user registered',
      message: `${firstName} ${lastName}`.trim() + ` (${email.toLowerCase()}) created an account.`,
      type: 'system',
      referenceType: 'user',
      referenceId: user.id,
      actionUrl: `/admin/users/${user.id}`,
      roles: ['admin'],
      push: false,
    }).catch(() => {})

    // Append the legal-acceptance audit row. Best-effort — if this
    // fails for any reason we don't roll back the signup; the user
    // row already carries the version so the dashboard gate stays
    // happy. The audit log is for forensics, not authorization.
    try {
      const h = await headers()
      const headerIp =
        (h.get('x-forwarded-for') || '').split(',')[0]?.trim() || null
      const ua = h.get('user-agent') || null
      await sql`
        INSERT INTO legal_acceptance_log
          (user_id, version, surface, ip_address, user_agent)
        VALUES
          (${user.id}, ${acceptanceVersion}, 'signup', ${headerIp}, ${ua})
        ON CONFLICT (user_id, version) DO NOTHING
      `
    } catch (legalAuditErr) {
      console.error('legal acceptance audit failed:', legalAuditErr)
    }

    // Honour the "no marketing messages" choice from the terms step.
    // `notification_promotions` is the column newsletter campaigns
    // filter on; a missing row there means "not opted out".
    if (optOutMarketing === true) {
      try {
        await sql`
          INSERT INTO user_preferences (id, user_id, notifications, notification_promotions)
          VALUES (${randomUUID()}, ${user.id}, true, false)
          ON CONFLICT (user_id) DO UPDATE SET
            notification_promotions = false,
            updated_at = NOW()
        `
      } catch (preferenceErr) {
        console.error('saving marketing opt-out failed:', preferenceErr)
      }
    }

    // ── Email verification via OTP ─────────────────────────────────
    // Instead of mailing a click-through link, we generate a 6-digit
    // code, stash it in Redis (10-min TTL, keyed by email), and email
    // it to the user. They type it back into the wizard, which calls
    // /api/auth/verify-email to flip `email_verified` AND create a
    // session — logging them straight in. Best-effort send: a mail
    // hiccup doesn't roll back the account (the user can resend).
    let otpSentOk = true
    try {
      const otp = generateOtp()
      await storeOtp(email, otp)
      await sendSignupOtpEmail(email, firstName, otp)
    } catch (otpErr) {
      otpSentOk = false
      console.error('signup OTP send failed:', otpErr)
      void recordSignupJourneyEvent({
        request,
        attemptId,
        userId: user.id,
        email: emailForLog,
        fullName: fullNameForLog,
        step: 'verify_email',
        eventType: 'otp_send_failed',
        errorCode: 'email_send_failed',
        errorMessage: 'Verification email failed to send after account creation.',
        ipAddress: ip !== 'unknown' ? ip : null,
        userAgent,
      })
    }

    if (otpSentOk) {
      void recordSignupJourneyEvent({
        request,
        attemptId,
        userId: user.id,
        email: emailForLog,
        fullName: fullNameForLog,
        step: 'verify_email',
        eventType: 'account_created',
        metadata: {
          method: 'email',
          strengthLabel: evaluation.label,
          hasPhone: Boolean(phone),
          hasDob: Boolean(normalizedDob),
        },
        ipAddress: ip !== 'unknown' ? ip : null,
        userAgent,
      })
    }

    // ── Security audit: append the signup event ────────────────────
    // We record IP and UA here so an admin can later investigate any
    // chain of events touching this account. `appendAuditEvent`
    // serialises through an advisory lock so the chain stays linear
    // even under concurrent signups.
    try {
      const h = await headers()
      await appendAuditEvent({
        eventType: 'signup',
        userId: user.id,
        ipAddress: (h.get('x-forwarded-for') || '').split(',')[0] || null,
        userAgent: h.get('user-agent') || null,
        eventData: { method: 'email', strength: evaluation.label },
      })
    } catch (auditErr) {
      // Auditing must never block a successful signup; we log and
      // move on. The chain remains valid because we simply skip
      // appending — we don't write a half-formed row.
      console.error('signup audit append failed:', auditErr)
    }

    return NextResponse.json({
      success: true,
      message: 'Account created. Enter the code we just emailed you to verify.'
    })

  } catch (error) {
    console.error('Signup error:', error)
    logSignupError('server_error', 'Unexpected server error during signup.', 500)
    return NextResponse.json(
      { error: 'Something went wrong' },
      { status: 500 }
    )
  }
}
