import { cookies } from 'next/headers'
import { sql } from '@/lib/db'
import { cached, KEYS } from '@/lib/redis'
import { isPlaceholderEmail, shouldRequireProfileCompletion } from '@/lib/auth-onboarding'
import {
  parsePgStringArray,
  type AuthPreferencesData,
  type AuthUserData,
  type InitialAuthState,
} from '@/lib/auth-bootstrap-helpers'

export interface SharedCachedUserMeRow {
  user_id: string
  email: string
  first_name: string
  last_name: string
  phone: string | null
  avatar_url: string | null
  username: string | null
  role: 'user' | 'staff' | 'admin' | null
  is_active: boolean | null
  is_super_admin: boolean | null
  can_manage_services?: boolean | null
  staff_policy_accepted_version: string | null
  staff_policy_accepted_at: string | null
  must_change_password: boolean | null
  email_verified: boolean | null
  date_of_birth: string | null
  bio: string | null
  website: string | null
  instagram: string | null
  twitter: string | null
  tiktok: string | null
  facebook: string | null
  linkedin: string | null
  youtube: string | null
  is_public: boolean | null
  gender: string | null
  cover_style: string | null
  legal_accepted_version: string | null
  legal_accepted_at: string | null
  p_skin_type: string | null
  p_concerns: unknown
  p_preferred_services: unknown
  p_preferred_location: string | null
  p_notifications: boolean | null
  p_welcome_dismissed: boolean | null
  p_avatar_intro_dismissed: boolean | null
  membership_tier: string | null
  membership_status: string | null
  membership_started_at: string | null
  membership_expires_at: string | null
  membership_funded_amount: string | number | null
  membership_balance: string | number | null
  glow_points: string | number | null
  profile_complete: boolean | null
  x_username: string | null
  has_social_auth: boolean | null
  has_recap_history?: boolean | null
}

function asRecord(val: unknown): Record<string, unknown> | null {
  if (!val) return null
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val)
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null
    } catch {
      return null
    }
  }
  if (typeof val === 'object' && !Array.isArray(val)) {
    return val as Record<string, unknown>
  }
  return null
}

function asNullableString(val: unknown): string | null {
  return typeof val === 'string' ? val : null
}

function asNullableBool(val: unknown): boolean | null {
  if (typeof val === 'boolean') return val
  return null
}

function normalizeDob(val: unknown): string | null {
  if (typeof val === 'string' && val.trim().length >= 10) {
    return val.trim().slice(0, 10)
  }
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString().slice(0, 10)
  }
  return null
}

function toSafeIsoString(val: unknown): string | null {
  if (!val) return null
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString()
  }
  if (typeof val === 'string' || typeof val === 'number') {
    const parsed = new Date(val)
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
  }
  return null
}

/**
 * Schema-resilient loader for `${KEYS.userMe}:${userId}` shared by both
 * `RootLayout` SSR bootstrap and `GET /api/auth/me`.
 *
 * Uses `to_jsonb(u)` / `to_jsonb(p)` (with a `SELECT * FROM users` fallback)
 * instead of enumerating 45 optional migration columns in SQL, so missing
 * optional columns (or a missing `user_preferences` table in partial
 * environments) never trigger 500s or auth redirect loops.
 */
export async function loadCachedUserMeRow(
  userId: string,
): Promise<SharedCachedUserMeRow | null> {
  const row = await cached<SharedCachedUserMeRow | null>(
    `${KEYS.userMe}:${userId}`,
    60,
    async () => {
      let u: Record<string, unknown> | null = null
      let p: Record<string, unknown> | null = null

      try {
        const rows = await sql`
          SELECT
            to_jsonb(u) AS u_json,
            to_jsonb(p) AS p_json
          FROM users u
          LEFT JOIN user_preferences p ON p.user_id = u.id
          WHERE u.id = ${userId}
          LIMIT 1
        `
        const rawRow = rows[0] as Record<string, unknown> | undefined
        u = asRecord(rawRow?.u_json)
        p = asRecord(rawRow?.p_json)
      } catch (joinErr) {
        console.warn(
          '[auth-me] user_preferences join failed, falling back to users table:',
          joinErr,
        )
        try {
          const rows = await sql`
            SELECT to_jsonb(u) AS u_json
            FROM users u
            WHERE u.id = ${userId}
            LIMIT 1
          `
          const rawRow = rows[0] as Record<string, unknown> | undefined
          u = asRecord(rawRow?.u_json)
        } catch (jsonbErr) {
          console.warn(
            '[auth-me] to_jsonb(u) failed, falling back to SELECT * FROM users:',
            jsonbErr,
          )
        }
      }

      if (!u || !u.id) {
        const fallbackRows = await sql`
          SELECT * FROM users WHERE id = ${userId} LIMIT 1
        `
        u = asRecord(fallbackRows[0])
      }

      if (!u || !u.id) return null

      let hasRecapHistory = (Number(u.bookings_count ?? 0) || 0) > 0
      if (!hasRecapHistory) {
        try {
          const histRows = await sql`
            SELECT EXISTS (
              SELECT 1
              FROM bookings
              WHERE user_id = ${userId}
                AND status IN ('confirmed', 'completed')
            ) AS has_booking
          `
          hasRecapHistory = histRows[0]?.has_booking === true
        } catch {
          hasRecapHistory = false
        }
      }

      const role =
        u.role === 'admin' || u.role === 'staff' || u.role === 'user'
          ? u.role
          : 'user'

      return {
        user_id: String(u.id),
        email: String(u.email ?? ''),
        first_name: String(u.first_name ?? ''),
        last_name: String(u.last_name ?? ''),
        phone: asNullableString(u.phone),
        avatar_url: asNullableString(u.avatar_url),
        username: asNullableString(u.username),
        role,
        is_active: u.is_active === false ? false : true,
        is_super_admin: u.is_super_admin === true,
        can_manage_services: u.can_manage_services === true,
        staff_policy_accepted_version: asNullableString(u.staff_policy_accepted_version),
        staff_policy_accepted_at: asNullableString(u.staff_policy_accepted_at),
        must_change_password: u.must_change_password === true,
        email_verified: u.email_verified === true,
        date_of_birth: normalizeDob(u.date_of_birth),
        bio: asNullableString(u.bio),
        website: asNullableString(u.website),
        instagram: asNullableString(u.instagram),
        twitter: asNullableString(u.twitter),
        tiktok: asNullableString(u.tiktok),
        facebook: asNullableString(u.facebook),
        linkedin: asNullableString(u.linkedin),
        youtube: asNullableString(u.youtube),
        is_public: u.is_public === false ? false : true,
        gender: asNullableString(u.gender),
        cover_style: asNullableString(u.cover_style),
        legal_accepted_version: asNullableString(u.legal_accepted_version),
        legal_accepted_at: asNullableString(u.legal_accepted_at),
        p_skin_type: p ? asNullableString(p.skin_type) : null,
        p_concerns: p && p.concerns !== undefined ? p.concerns : null,
        p_preferred_services:
          p && p.preferred_services !== undefined ? p.preferred_services : null,
        p_preferred_location: p ? asNullableString(p.preferred_location) : null,
        p_notifications: p ? asNullableBool(p.notifications) : null,
        p_welcome_dismissed: p ? asNullableBool(p.welcome_dismissed) : null,
        p_avatar_intro_dismissed: p ? asNullableBool(p.avatar_intro_dismissed) : null,
        membership_tier: asNullableString(u.membership_tier),
        membership_status: asNullableString(u.membership_status),
        membership_started_at: asNullableString(u.membership_started_at),
        membership_expires_at: asNullableString(u.membership_expires_at),
        membership_funded_amount:
          typeof u.membership_funded_amount === 'number' ||
          typeof u.membership_funded_amount === 'string'
            ? u.membership_funded_amount
            : 0,
        membership_balance:
          typeof u.membership_balance === 'number' ||
          typeof u.membership_balance === 'string'
            ? u.membership_balance
            : 0,
        glow_points:
          typeof u.glow_points === 'number' || typeof u.glow_points === 'string'
            ? u.glow_points
            : 0,
        profile_complete: u.profile_complete === true,
        x_username: asNullableString(u.x_username),
        has_social_auth: Boolean(u.google_id || u.microsoft_id || u.x_id),
        has_recap_history: hasRecapHistory,
      }
    },
  )

  if (row && typeof row === 'object' && typeof row.user_id === 'string' && row.user_id.length > 0) {
    return row
  }
  return null
}

/**
 * Resolves the signed-in user once on the server in `RootLayout` so the very
 * first HTML byte and first React hydration pass ALREADY know whether the user
 * is logged in — eliminating the 1–3s "Sign In / skeleton" flash and eliminating
 * redundant `/api/auth/me` calls on every page load.
 *
 * - Guests (no `session_id` cookie): 0ms, zero DB queries.
 * - Logged-in users: 1 lightweight PK session check + Redis-cached user row.
 * - Any transient DB error fails gracefully (`resolved: false`) so SSR never
 *   crashes and the client falls back to `/api/auth/me`.
 */
export async function getServerInitialAuth(): Promise<InitialAuthState> {
  let sessionId: string | undefined
  try {
    const cookieStore = await cookies()
    sessionId = cookieStore.get('session_id')?.value
  } catch {
    return {
      user: null,
      preferences: null,
      hasSessionCookie: false,
      resolved: false,
    }
  }

  if (!sessionId) {
    return {
      user: null,
      preferences: null,
      hasSessionCookie: false,
      resolved: true,
    }
  }

  try {
    const sessionRows = await sql`
      SELECT user_id
      FROM sessions
      WHERE id = ${sessionId} AND expires_at > NOW()
      LIMIT 1
    `
    if (sessionRows.length === 0) {
      return {
        user: null,
        preferences: null,
        hasSessionCookie: false,
        resolved: true,
      }
    }

    const userId = sessionRows[0].user_id as string
    const row = await loadCachedUserMeRow(userId)

    if (!row || row.is_active === false) {
      return {
        user: null,
        preferences: null,
        hasSessionCookie: false,
        resolved: true,
      }
    }

    const user: AuthUserData = {
      id: row.user_id,
      email: row.email,
      firstName: row.first_name,
      lastName: row.last_name,
      phone: row.phone,
      avatarUrl: row.avatar_url,
      role: row.role || 'user',
      isSuperAdmin: row.is_super_admin === true,
      username: row.username,
      dateOfBirth: row.date_of_birth || null,
      isPublic: row.is_public === false ? false : true,
      gender: row.gender === 'male' || row.gender === 'female' ? row.gender : null,
      coverStyle:
        typeof row.cover_style === 'string' && row.cover_style !== ''
          ? row.cover_style
          : null,
      legalAcceptedVersion:
        typeof row.legal_accepted_version === 'string' &&
        row.legal_accepted_version !== ''
          ? row.legal_accepted_version
          : null,
      legalAcceptedAt: toSafeIsoString(row.legal_accepted_at),
      staffPolicyAcceptedVersion:
        typeof row.staff_policy_accepted_version === 'string' &&
        row.staff_policy_accepted_version !== ''
          ? row.staff_policy_accepted_version
          : null,
      staffPolicyAcceptedAt: toSafeIsoString(row.staff_policy_accepted_at),
      mustChangePassword: row.must_change_password === true,
      emailVerified: row.email_verified === true,
      emailIsPlaceholder: isPlaceholderEmail(row.email),
      profileComplete: row.profile_complete === true,
      xUsername: row.x_username ?? null,
      hasSocialAuth: row.has_social_auth === true,
      needsProfileCompletion: shouldRequireProfileCompletion({
        role: row.role || 'user',
        profileComplete: row.profile_complete === true,
        hasSocialAuth: row.has_social_auth === true,
        email: row.email,
      }),
      membership: {
        tier: row.membership_tier ?? null,
        status: row.membership_status ?? null,
        startedAt: toSafeIsoString(row.membership_started_at),
        expiresAt: toSafeIsoString(row.membership_expires_at),
        fundedAmount: Number(row.membership_funded_amount ?? 0) || 0,
        balance: Number(row.membership_balance ?? 0) || 0,
        glowPoints: Number(row.glow_points ?? 0) || 0,
      },
    }

    const hasPrefs =
      row.p_skin_type !== null ||
      row.p_concerns !== null ||
      row.p_preferred_services !== null ||
      row.p_preferred_location !== null ||
      row.p_notifications !== null

    const preferences: AuthPreferencesData | null = hasPrefs
      ? {
          skinType: row.p_skin_type || '',
          concerns: parsePgStringArray(row.p_concerns),
          preferredServices: parsePgStringArray(row.p_preferred_services),
          preferredLocation: row.p_preferred_location || '',
          notifications: row.p_notifications ?? true,
        }
      : null

    return {
      user,
      preferences,
      hasSessionCookie: true,
      resolved: true,
    }
  } catch (err) {
    console.error('[server-auth-bootstrap] Failed to resolve initial session:', err)
    return {
      user: null,
      preferences: null,
      hasSessionCookie: true,
      resolved: false,
    }
  }
}
