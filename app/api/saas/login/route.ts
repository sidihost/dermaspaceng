import { NextRequest, NextResponse } from 'next/server'
import {
  applyTenantSessionCookie,
  authenticateTenant,
  createTenantSession,
} from '@/lib/saas-auth'

// POST /api/saas/login — sign a company into the Derma AI SaaS dashboard.
export async function POST(request: NextRequest) {
  let body: { email?: string; password?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
  }

  const email = (body.email ?? '').trim()
  const password = body.password ?? ''
  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required.' }, { status: 400 })
  }

  const { tenant, error } = await authenticateTenant(email, password)
  if (error || !tenant) {
    return NextResponse.json({ error: error ?? 'Sign in failed.' }, { status: 401 })
  }

  const sessionId = await createTenantSession(tenant.id)
  const response = NextResponse.json(
    { success: true },
    { headers: { 'Cache-Control': 'no-store' } },
  )
  applyTenantSessionCookie(response, sessionId, request)
  return response
}
