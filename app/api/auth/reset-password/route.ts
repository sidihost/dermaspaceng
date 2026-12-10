import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import bcrypt from 'bcryptjs'
import { invalidateUserMe } from '@/lib/redis'
import { clearAuthUidCookie } from '@/lib/auth-cache-cookie'
import { getAuthCookieOptions } from '@/lib/cookie-options'

export async function POST(request: Request) {
  try {
    const body = await request.json()
    const { token, password } = body

    if (!token || !password) {
      return NextResponse.json(
        { error: 'Token and password are required' },
        { status: 400 }
      )
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: 'Password must be at least 8 characters' },
        { status: 400 }
      )
    }

    // Find user with valid reset token
    const users = await sql`
      SELECT id, email, first_name, password_reset_expires
      FROM users 
      WHERE password_reset_token = ${token}
      LIMIT 1
    `

    if (users.length === 0) {
      return NextResponse.json(
        { error: 'Invalid or expired reset link. Please request a new one.' },
        { status: 400 }
      )
    }

    const user = users[0]

    // Check if token has expired
    if (!user.password_reset_expires || new Date(user.password_reset_expires) < new Date()) {
      return NextResponse.json(
        { error: 'Reset link has expired. Please request a new one.' },
        { status: 400 }
      )
    }

    // Hash new password
    const passwordHash = await bcrypt.hash(password, 12)

    // Update password, clear reset token, and clear forced password rotation flag if present
    try {
      await sql`
        UPDATE users 
        SET password_hash = ${passwordHash},
            password_reset_token = NULL,
            password_reset_expires = NULL,
            must_change_password = FALSE,
            updated_at = NOW()
        WHERE id = ${user.id}
      `
    } catch {
      await sql`
        UPDATE users 
        SET password_hash = ${passwordHash},
            password_reset_token = NULL,
            password_reset_expires = NULL,
            updated_at = NOW()
        WHERE id = ${user.id}
      `
    }

    // Invalidate all existing sessions for security and bust /api/auth/me cache
    await sql`
      DELETE FROM sessions WHERE user_id = ${user.id}
    `
    await invalidateUserMe(String(user.id)).catch(() => {})

    const response = NextResponse.json(
      {
        success: true,
        message: 'Password has been reset successfully. You can now sign in.',
      },
      { headers: { 'Cache-Control': 'no-store' } },
    )
    response.cookies.set(
      'session_id',
      '',
      getAuthCookieOptions({ maxAge: 0, expires: new Date(0) }, request),
    )
    clearAuthUidCookie(response, request)
    return response
  } catch (error) {
    console.error('Reset password error:', error)
    return NextResponse.json(
      { error: 'Something went wrong. Please try again.' },
      { status: 500 }
    )
  }
}
