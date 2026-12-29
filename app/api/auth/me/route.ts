import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { sql } from '@/lib/db'
import { isPlaceholderEmail, shouldRequireProfileCompletion } from '@/lib/auth-onboarding'
import { getFestiveState } from '@/lib/feature-flags'
import { buildSignedCelebrationPath } from '@/lib/celebration-tokens'
import { applyAuthUidCookie, clearAuthUidCookie } from '@/lib/auth-cache-cookie'
import { loadCachedUserMeRow } from '@/lib/server-auth-bootstrap'

/*
 * /api/auth/me — hydrates the signed-in user for the client.
 *
 * Two-stage design (perf-critical, called on every navigation by the
 * mobile-nav profile slot, dashboard widgets, etc.):
 *
 *   1. Quick Postgres lookup of `sessions` to resolve the cookie
 *      session-id → user-id. This MUST be live (not cached) because
 *      it's the security-relevant step — if the row was deleted by
 *      a logout/expiry we have to honour that immediately.
 *
 *   2. Redis-cached read of the much heavier
 *      users LEFT JOIN user_preferences blob. Keyed by USER ID (not
 *      session id) so a profile update on any device invalidates the
 *      cache for ALL of that user's logged-in sessions in a single
 *      `invalidateUserMe(userId)` call from
 *      /api/auth/profile, /api/auth/password, etc.
 *
 * On a Redis hit the route is roughly 10–20ms end-to-end (one quick
 * `SELECT user_id FROM sessions WHERE id = $1` + one Redis GET) vs.
 * the previous ~250–400ms join-on-every-call. A 60s TTL bounds
 * staleness in case someone forgets to invalidate.
 */

const NO_STORE = 'private, no-store, max-age=0'

function unauthenticated(
  error: string,
  status = 401,
  clearUid = false,
  request?: Request,
) {
  const res = NextResponse.json(
    { error },
    { status, headers: { 'Cache-Control': NO_STORE } },
  )
  if (clearUid) {
    clearAuthUidCookie(res, request)
  }
  return res
}

export async function GET(request: Request) {
  try {
    const cookieStore = await cookies()
    const sessionId = cookieStore.get('session_id')?.value

    if (!sessionId) {
      return unauthenticated('Not authenticated', 401, true, request)
    }

    // STAGE 1 — live session check. Tiny single-row PK lookup; can't
    // be cached because logout/expiry must take effect instantly.
    const sessionRows = await sql`
      SELECT user_id
      FROM sessions
      WHERE id = ${sessionId} AND expires_at > NOW()
      LIMIT 1
    `
    if (sessionRows.length === 0) {
      return unauthenticated('Session expired', 401, true, request)
    }
    const userId = sessionRows[0].user_id as string

    // STAGE 2 — schema-safe user + preferences lookup, served from Redis when warm.
    const session = await loadCachedUserMeRow(userId)

    if (!session) {
      // Defensive — session row pointed at a missing user. Treat as
      // expired so the client clears its state.
      return unauthenticated('Session expired', 401, true, request)
    }

    if (session.is_active === false) {
      try {
        await sql`DELETE FROM sessions WHERE id = ${sessionId}`
      } catch {
        /* best-effort */
      }
      return unauthenticated('Account suspended', 401, true, request)
    }

    // Re-shape preferences for the response. We keep the legacy
    // `preferences[0]` access pattern below so the JSON output matches
    // what every existing consumer already expects.
    const hasPrefs =
      session.p_skin_type !== null ||
      session.p_concerns !== null ||
      session.p_preferred_services !== null ||
      session.p_preferred_location !== null ||
      session.p_notifications !== null ||
      session.p_welcome_dismissed !== null ||
      session.p_avatar_intro_dismissed !== null
    const preferences = hasPrefs
      ? [{
          skin_type: session.p_skin_type,
          concerns: session.p_concerns,
          preferred_services: session.p_preferred_services,
          preferred_location: session.p_preferred_location,
          notifications: session.p_notifications,
          welcome_dismissed: session.p_welcome_dismissed,
          avatar_intro_dismissed: session.p_avatar_intro_dismissed,
        }]
      : []

    // Helper to ensure we always return an array (PostgreSQL may return string or array)
    const parseArray = (value: unknown): string[] => {
      if (Array.isArray(value)) return value
      if (typeof value === 'string' && value.startsWith('{') && value.endsWith('}')) {
        // PostgreSQL array format: {item1,item2,item3}
        return value.slice(1, -1).split(',').filter(Boolean).map(s => s.replace(/^"|"$/g, ''))
      }
      return []
    }

    const welcomeDismissed = preferences.length > 0 ? (preferences[0].welcome_dismissed || false) : false
    // Whether the user has already seen + dismissed the curated-avatar
    // intro modal. The dashboard reads this on first load to decide
    // whether the tour pops up — null/missing rows count as "not seen".
    const avatarIntroDismissed = preferences.length > 0 ? (preferences[0].avatar_intro_dismissed || false) : false

    let festiveEnabled = false
    try {
      const festiveState = await getFestiveState()
      festiveEnabled = festiveState.enabled === true
    } catch {
      festiveEnabled = false
    }

    const safeCelebrationPath = (
      params: Parameters<typeof buildSignedCelebrationPath>[0],
    ): string | null => {
      try {
        return buildSignedCelebrationPath(params)
      } catch (err) {
        console.warn(`[auth-me] celebration link (${params.occasion}) skipped:`, err)
        return null
      }
    }

    const safeIso = (value: unknown): string | null => {
      if (!value) return null
      const d = value instanceof Date ? value : new Date(String(value))
      return Number.isNaN(d.getTime()) ? null : d.toISOString()
    }

    const now = new Date()
    const hasRecapHistory = session.has_recap_history === true
    const celebrationLinks = hasRecapHistory
      ? {
          birthday: safeCelebrationPath({
            occasion: 'birthday',
            userId: session.user_id,
            dobIso: session.date_of_birth,
            now,
          }),
          christmas: safeCelebrationPath({
            occasion: 'christmas',
            userId: session.user_id,
            festiveEnabled,
            now,
          }),
          newYear: safeCelebrationPath({
            occasion: 'new-year',
            userId: session.user_id,
            now,
          }),
        }
      : {
          birthday: null,
          christmas: null,
          newYear: null,
        }

    const response = NextResponse.json({
      user: {
        id: session.user_id,
        email: session.email,
        firstName: session.first_name,
        lastName: session.last_name,
        phone: session.phone,
        avatarUrl: session.avatar_url,
        // Surface the role so the header can pick the right default
        // avatar (admin / staff get the branded portraits in
        // /public/avatars; everyone else falls back to initials or
        // their uploaded photo).
        role: session.role || 'user',
        // Developer / Sidihost super-admin flag. Lets the client side
        // hide platform-only controls without a second request.
        isSuperAdmin: session.is_super_admin === true,
        username: session.username,
        dateOfBirth: session.date_of_birth || null,
        bio: session.bio || null,
        website: session.website || null,
        instagram: session.instagram || null,
        twitter: session.twitter || null,
        tiktok: session.tiktok || null,
        facebook: session.facebook || null,
        linkedin: session.linkedin || null,
        youtube: session.youtube || null,
        // Coerce to a real boolean — Postgres returns `true`/`false`
        // but some driver wrappers hand it back as a string. Legacy
        // rows default to TRUE via the migration's column default.
        isPublic: session.is_public === false ? false : true,
        gender: (session.gender === 'male' || session.gender === 'female') ? session.gender : null,
        coverStyle:
          typeof session.cover_style === 'string' && session.cover_style !== ''
            ? session.cover_style
            : null,
        /*
         * Legal-pack acceptance — null/null for legacy users. The
         * client compares `legalAcceptedVersion` to
         * `CURRENT_LEGAL_VERSION` from `lib/legal.ts`; any mismatch
         * (including null) triggers the dashboard gate.
         */
        legalAcceptedVersion:
          typeof session.legal_accepted_version === 'string' &&
          session.legal_accepted_version !== ''
            ? session.legal_accepted_version
            : null,
        legalAcceptedAt: safeIso(session.legal_accepted_at),
        // Staff policy — only meaningful for operator roles, but
        // we always surface so the client doesn't have to guess.
        staffPolicyAcceptedVersion:
          typeof session.staff_policy_accepted_version === 'string' &&
          session.staff_policy_accepted_version !== ''
            ? session.staff_policy_accepted_version
            : null,
        staffPolicyAcceptedAt: safeIso(session.staff_policy_accepted_at),
        // First-sign-in flags. Read by the AdminWelcomeGate to decide
        // whether to prompt for a new password / a real email address.
        // We treat any sentinel `pending+...@dermaspaceng.invalid`
        // address as "no email set yet" so the gate can still reach
        // out to the seeded admin rows we placeholder.
        mustChangePassword: session.must_change_password === true,
        emailVerified: session.email_verified === true,
        emailIsPlaceholder: isPlaceholderEmail(session.email),
        profileComplete: session.profile_complete === true,
        xUsername: session.x_username ?? null,
        hasSocialAuth: session.has_social_auth === true,
        needsProfileCompletion: shouldRequireProfileCompletion({
          role: session.role || 'user',
          profileComplete: session.profile_complete === true,
          hasSocialAuth: session.has_social_auth === true,
          email: session.email,
        }),
        // Membership block — flat shape that matches what the
        // dashboard membership card and the "Member" stat tile
        // expect. We always return an object (with `tier: null`
        // for legacy / non-members) so client code can rely on
        // the property existing instead of optional-chaining
        // through `user.membership?.tier`.
        membership: {
          tier: session.membership_tier ?? null,
          status: session.membership_status ?? null,
          startedAt: safeIso(session.membership_started_at),
          expiresAt: safeIso(session.membership_expires_at),
          fundedAmount: Number(session.membership_funded_amount ?? 0) || 0,
          balance: Number(session.membership_balance ?? 0) || 0,
          // Glow Points loyalty balance. Always a number; safe for
          // formatting even on legacy / non-member rows.
          glowPoints: Number(session.glow_points ?? 0) || 0,
        },
      },
      preferences: preferences.length > 0 ? {
        skinType: preferences[0].skin_type || '',
        concerns: parseArray(preferences[0].concerns),
        preferredServices: parseArray(preferences[0].preferred_services),
        preferredLocation: preferences[0].preferred_location || '',
        notifications: preferences[0].notifications ?? true
      } : null,
      welcomeDismissed,
      avatarIntroDismissed,
      celebrationLinks,
    })

    // Never let the browser HTTP cache reuse this response: a cached 200
    // would keep showing the signed-in user after logout (and the previous
    // user after switching accounts) until a hard refresh.
    response.headers.set('Cache-Control', NO_STORE)
    try {
      applyAuthUidCookie(response, session.user_id, request)
    } catch (cookieErr) {
      console.warn('[auth-me] applyAuthUidCookie skipped:', cookieErr)
    }
    return response
  } catch (error) {
    console.error('Auth check error:', error)
    return unauthenticated('Server error', 500, false, request)
  }
}
