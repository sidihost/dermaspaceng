import { sql } from '@/lib/db'
import { cookies } from 'next/headers'
import { cache } from 'react'
import bcrypt from 'bcryptjs'
import { v4 as uuidv4 } from 'uuid'

export interface User {
  id: string
  email: string
  first_name: string
  last_name: string
  phone: string | null
  email_verified: boolean
  role: 'user' | 'staff' | 'admin'
  is_active: boolean
  /**
   * Developer / Sidihost-team super-admin flag. The super admin sees
   * every surface in the admin console (QStash schedules, feature
   * flags, system / environment health, etc.); regular admins like
   * Itunu and Franca have a tighter view. Defaults to `false` for
   * legacy rows and is provisioned via scripts/100-setup-admin-team.sql.
   */
  is_super_admin: boolean
  /**
   * Service Editor permission. When true, a `staff`-role user is
   * allowed to manage the services catalog (categories, treatments,
   * prices) the same way an admin can. Admins implicitly have this
   * perm regardless of the column value. Defaults to false; admins
   * grant it from /admin/staff.
   */
  can_manage_services: boolean
  profile_complete?: boolean
  x_username?: string | null
  has_social_auth?: boolean
  avatar_url?: string | null
  gender?: 'male' | 'female' | null
  username?: string | null
  created_at: Date
}

export interface Session {
  id: string
  user_id: string
  device_info: string
  ip_address: string
  created_at: Date
  expires_at: Date
}

function mapUserRow(row: Record<string, unknown>): User {
  const role =
    row.role === 'admin' || row.role === 'staff' || row.role === 'user'
      ? row.role
      : 'user'
  const gender =
    row.gender === 'male' || row.gender === 'female' ? row.gender : null

  return {
    id: String(row.id),
    email: String(row.email ?? ''),
    first_name: String(row.first_name ?? ''),
    last_name: String(row.last_name ?? ''),
    phone: typeof row.phone === 'string' ? row.phone : null,
    email_verified: row.email_verified === true,
    role,
    is_active: row.is_active === false ? false : true,
    is_super_admin: row.is_super_admin === true,
    can_manage_services: row.can_manage_services === true,
    profile_complete: row.profile_complete === true,
    x_username: typeof row.x_username === 'string' ? row.x_username : null,
    has_social_auth: Boolean(row.google_id || row.microsoft_id || row.x_id),
    avatar_url: typeof row.avatar_url === 'string' ? row.avatar_url : null,
    gender,
    username: typeof row.username === 'string' ? row.username : null,
    created_at:
      row.created_at instanceof Date
        ? row.created_at
        : new Date(String(row.created_at ?? Date.now())),
  }
}

// Hash password
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12)
}

// Verify password
export async function verifyPassword(password: string, hashedPassword: string): Promise<boolean> {
  return bcrypt.compare(password, hashedPassword)
}

// Create user
export async function createUser(data: {
  email: string
  password: string
  firstName: string
  lastName: string
  phone?: string
  /**
   * ISO date string (YYYY-MM-DD). Optional — we never required DOB at signup
   * before and we still don't want to make it a hard block for existing
   * OAuth flows. Passed straight to Postgres as a DATE.
   */
  dateOfBirth?: string | null
  /**
   * Gender ('male' or 'female'). Defaults to null for legacy OAuth signups,
   * but when present triggers assignment of a sensible default avatar from
   * the gender-appropriate pool (so male users see male avatars, etc.).
   */
  gender?: 'male' | 'female' | null
  /**
   * Version string of the legal pack the user accepted on the signup
   * screen, e.g. '2026-04-26'. When present we stamp it onto the new
   * user row so the dashboard gate skips this user immediately on
   * their first signed-in visit. Legacy / OAuth flows that don't
   * surface the modal pass `null`, in which case the gate WILL fire
   * the first time they reach /dashboard — which is the desired
   * fallback behaviour, not a bug.
   */
  legalAcceptedVersion?: string | null
}): Promise<{ user: User | null; error: string | null }> {
  try {
    const normalizedEmail = data.email.trim().toLowerCase()
    // Check if user exists
    const existing = await sql`SELECT id FROM users WHERE LOWER(email) = ${normalizedEmail}`
    if (existing.length > 0) {
      return { user: null, error: 'Email already registered' }
    }

    const id = uuidv4()
    const hashedPassword = await hashPassword(data.password)
    const verificationToken = uuidv4()

    // Normalise DOB: empty string -> null so Postgres doesn't reject it.
    const dob = data.dateOfBirth && data.dateOfBirth.trim() !== '' ? data.dateOfBirth : null

    // Normalise gender — only accept 'male' / 'female', anything else
    // becomes null so we don't try to write an unsupported value to a
    // constrained column.
    const gender: 'male' | 'female' | null =
      data.gender === 'male' || data.gender === 'female' ? data.gender : null

    // Assign a default avatar matching the chosen gender. We pick a
    // deterministic tile based on user id so every new account lands
    // on a slightly different starter portrait. Users can change it
    // later from the avatar picker. When gender is unknown we leave
    // avatar_url NULL and render initials instead.
    const pool =
      gender === 'male'
        ? ['/avatars/m1.jpg', '/avatars/m2.jpg', '/avatars/m3.jpg', '/avatars/m4.jpg', '/avatars/m5.jpg', '/avatars/m6.jpg']
        : gender === 'female'
          ? ['/avatars/f1.jpg', '/avatars/f2.jpg', '/avatars/f3.jpg', '/avatars/f4.jpg', '/avatars/f5.jpg', '/avatars/f6.jpg']
          : []
    let defaultAvatar: string | null = null
    if (pool.length > 0) {
      // Hash the uuid to an index without pulling in a hashing lib.
      let acc = 0
      for (let i = 0; i < id.length; i++) acc = (acc + id.charCodeAt(i)) % 997
      defaultAvatar = pool[acc % pool.length]
    }

    // Capture the legal version at signup-time. We pass it straight
    // through to the row insert (not a follow-up UPDATE) so a future
    // user lookup can never observe a half-finished user without an
    // accepted version. The companion audit row in
    // `legal_acceptance_log` is written by the signup route after
    // this returns — keeping that work out of `createUser` keeps
    // this helper free of HTTP-layer concerns (IP, user-agent).
    const legalVersion: string | null =
      typeof data.legalAcceptedVersion === 'string' && data.legalAcceptedVersion !== ''
        ? data.legalAcceptedVersion
        : null
    const legalAt: string | null = legalVersion ? new Date().toISOString() : null

    await sql`
      INSERT INTO users (
        id, email, password_hash, first_name, last_name, phone,
        verification_token, date_of_birth, gender, avatar_url,
        legal_accepted_version, legal_accepted_at, email_verified, role
      )
      VALUES (
        ${id}, ${normalizedEmail}, ${hashedPassword},
        ${data.firstName}, ${data.lastName}, ${data.phone || null},
        ${verificationToken}, ${dob}, ${gender}, ${defaultAvatar},
        ${legalVersion}, ${legalAt}, false, 'user'
      )
    `

    const users = await sql`SELECT * FROM users WHERE id = ${id} LIMIT 1`

    return {
      user: users[0] ? mapUserRow(users[0] as Record<string, unknown>) : null,
      error: null,
    }
  } catch (error) {
    console.error('Create user error:', error)
    return { user: null, error: 'Failed to create account' }
  }
}

// Authenticate user (supports email or username)
export async function authenticateUser(
  identifier: string,
  password: string,
): Promise<{
  user: User | null
  error: string | null
  suspendedUser?: { id: string; email: string; role: string }
}> {
  try {
    // Check if identifier is an email or username
    const trimmed = identifier.trim()
    const isEmail = trimmed.includes('@')

    let users
    if (isEmail) {
      users = await sql`SELECT * FROM users WHERE LOWER(email) = LOWER(${trimmed}) LIMIT 1`
    } else {
      users = await sql`SELECT * FROM users WHERE LOWER(username) = LOWER(${trimmed}) LIMIT 1`
    }

    if (users.length === 0) {
      return { user: null, error: 'Invalid email/username or password' }
    }

    const user = users[0] as Record<string, unknown>
    if (typeof user.password_hash !== 'string' || !user.password_hash) {
      return { user: null, error: 'Invalid email/username or password' }
    }
    const isValid = await verifyPassword(password, user.password_hash)

    if (!isValid) {
      return { user: null, error: 'Invalid email/username or password' }
    }

    // Check if account is active (only reached after valid password verification)
    if (user.is_active === false) {
      return {
        user: null,
        error: 'Your account has been suspended. Please contact support.',
        suspendedUser: {
          id: String(user.id),
          email: String(user.email || ''),
          role: String(user.role || 'user'),
        },
      }
    }

    return {
      user: mapUserRow(user),
      error: null,
    }
  } catch (error) {
    console.error('Auth error:', error)
    return { user: null, error: 'Authentication failed' }
  }
}

// Create session
export async function createSession(userId: string, deviceInfo: string, ipAddress: string): Promise<string> {
  const sessionId = uuidv4()
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days

  await sql`
    INSERT INTO sessions (id, user_id, device_info, ip_address, expires_at)
    VALUES (${sessionId}, ${userId}, ${deviceInfo}, ${ipAddress}, ${expiresAt})
  `

  return sessionId
}

// Get session
export async function getSession(sessionId: string): Promise<Session | null> {
  try {
    const sessions = await sql`
      SELECT * FROM sessions 
      WHERE id = ${sessionId} AND expires_at > NOW()
      LIMIT 1
    `
    return (sessions[0] as Session) || null
  } catch (err) {
    console.error('[auth] getSession error:', err)
    return null
  }
}

// Get current user
export async function getCurrentUser(): Promise<User | null> {
  let sessionId: string | undefined
  try {
    const cookieStore = await cookies()
    sessionId = cookieStore.get('session_id')?.value
  } catch {
    return null
  }

  if (!sessionId) return null

  try {
    const session = await getSession(sessionId)
    if (!session) return null

    // Use SELECT * instead of enumerating optional migration columns so
    // partial/drifted DB schemas never cause getCurrentUser() to fail
    // while authenticateUser() or /api/auth/me succeeds.
    const users = await sql`
      SELECT * FROM users WHERE id = ${session.user_id} LIMIT 1
    `

    const rawRow = users[0] as Record<string, unknown> | undefined
    if (!rawRow) return null

    const user = mapUserRow(rawRow)

    // Hard gate on is_active. Without this, a customer or staff
    // member who was just suspended via the admin console would
    // continue browsing happily until their cookie expired — the
    // user reported "When I suspend user or staff it doesn't reflect
    // on their end". By denying the session at session-resolution
    // time we make suspension take effect on the very next request
    // they make. We also tear down the session row so their cookie
    // is dead-on-arrival next time too.
    if (user.is_active === false) {
      try {
        await sql`DELETE FROM sessions WHERE id = ${sessionId}`
      } catch {
        /* best-effort */
      }
      return null
    }

    return user
  } catch (err) {
    console.error('[auth] getCurrentUser error:', err)
    return null
  }
}

/**
 * Request-memoized wrapper around getCurrentUser().
 *
 * Feature-flag checks can fire several times per render (header, footer,
 * multiple gated sections). React's `cache()` dedupes the underlying
 * session lookup to a single DB round-trip per request, so making flag
 * resolution role-aware doesn't multiply session queries.
 */
export const getCurrentUserCached = cache(getCurrentUser)

// Delete session (logout)
export async function deleteSession(sessionId: string): Promise<void> {
  await sql`DELETE FROM sessions WHERE id = ${sessionId}`
}

// Verify email
export async function verifyEmail(token: string): Promise<boolean> {
  try {
    const result = await sql`
      UPDATE users SET email_verified = true, verification_token = null
      WHERE verification_token = ${token}
      RETURNING id
    `
    return result.length > 0
  } catch {
    return false
  }
}

// Check for new device login
export async function checkNewDevice(userId: string, deviceInfo: string): Promise<boolean> {
  const sessions = await sql`
    SELECT id FROM sessions 
    WHERE user_id = ${userId} AND device_info = ${deviceInfo}
  `
  return sessions.length === 0
}

// Verify hCaptcha
export async function verifyHCaptcha(token: string): Promise<boolean> {
  const cleaned = typeof token === 'string' ? token.trim() : ''
  const secret = process.env.HCAPTCHA_SECRET_KEY
  if (!cleaned || !secret) {
    return false
  }
  try {
    const body = new URLSearchParams({
      response: cleaned,
      secret,
    })
    const response = await fetch('https://hcaptcha.com/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    })
    if (!response.ok) return false
    const data = await response.json()
    return data?.success === true
  } catch {
    return false
  }
}

// Role checking helpers
export function isAdmin(user: User | null): boolean {
  return user?.role === 'admin'
}

export function isStaff(user: User | null): boolean {
  return user?.role === 'staff'
}

export function isAdminOrStaff(user: User | null): boolean {
  return user?.role === 'admin' || user?.role === 'staff'
}

// Require specific roles - throws if not authorized
export async function requireAdmin(): Promise<User> {
  const user = await getCurrentUser()
  if (!user || user.role !== 'admin') {
    throw new Error('Unauthorized: Admin access required')
  }
  return user
}

export async function requireStaff(): Promise<User> {
  const user = await getCurrentUser()
  if (!user || (user.role !== 'staff' && user.role !== 'admin')) {
    throw new Error('Unauthorized: Staff access required')
  }
  return user
}

export async function requireAdminOrStaff(): Promise<User> {
  const user = await getCurrentUser()
  if (!user || !['admin', 'staff'].includes(user.role)) {
    throw new Error('Unauthorized: Staff or Admin access required')
  }
  return user
}

/**
 * Allow access to the services catalog admin surface.
 *
 * Admins always pass; staff need `can_manage_services=true`. Anyone
 * else (regular users, signed-out, deactivated) is rejected. We
 * keep this as a single helper so every services-catalog API route
 * agrees on who can edit, and a future change to the rule (e.g. a
 * second perm column) lives in one place.
 */
export async function requireServiceManager(): Promise<User> {
  const user = await getCurrentUser()
  if (!user || user.is_active === false) {
    throw new Error('Unauthorized: Service editor access required')
  }
  if (user.role === 'admin') return user
  if (user.role === 'staff' && user.can_manage_services) return user
  throw new Error('Unauthorized: Service editor access required')
}

// Get user by ID (for admin purposes)
export async function getUserById(userId: string): Promise<User | null> {
  try {
    const users = await sql`
      SELECT * FROM users WHERE id = ${userId} LIMIT 1
    `
    const rawRow = users[0] as Record<string, unknown> | undefined
    return rawRow ? mapUserRow(rawRow) : null
  } catch (err) {
    console.error('[auth] getUserById error:', err)
    return null
  }
}

/**
 * Require the developer / Sidihost super admin. Used by API routes that
 * expose platform-level controls (QStash schedules, feature flags,
 * system health). Throws when the caller is not flagged as a super
 * admin so the surrounding try/catch can return a 401/403.
 */
export async function requireSuperAdmin(): Promise<User> {
  const user = await getCurrentUser()
  if (!user || user.role !== 'admin' || !user.is_super_admin) {
    throw new Error('Unauthorized: Super admin access required')
  }
  return user
}

// Update user role (admin only)
export async function updateUserRole(userId: string, role: 'user' | 'staff' | 'admin'): Promise<boolean> {
  try {
    await sql`UPDATE users SET role = ${role} WHERE id = ${userId}`
    return true
  } catch {
    return false
  }
}

// Toggle user active status (admin only)
export async function toggleUserActive(userId: string, isActive: boolean): Promise<boolean> {
  try {
    await sql`UPDATE users SET is_active = ${isActive} WHERE id = ${userId}`
    return true
  } catch {
    return false
  }
}
