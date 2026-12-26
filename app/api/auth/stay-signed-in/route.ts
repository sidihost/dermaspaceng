import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getAuthCookieOptions } from '@/lib/cookie-options'
import { applyAuthUidCookie } from '@/lib/auth-cache-cookie'
import { applyStayChoice } from '@/lib/stay-signed-in-session'

const NO_STORE = { 'Cache-Control': 'no-store' }

/**
 * POST /api/auth/stay-signed-in  { stay: boolean }
 *
 * Answers "Stay signed in?" for the caller's own session. The session id only
 * ever comes from the HttpOnly cookie, never from the request body.
 */
export async function POST(request: NextRequest) {
  // JSON only: a cross-site form cannot send this without a CORS preflight.
  if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) {
    return NextResponse.json({ error: 'Invalid request' }, { status: 415, headers: NO_STORE })
  }
  const body = (await request.json().catch(() => null)) as { stay?: unknown } | null
  if (typeof body?.stay !== 'boolean') {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400, headers: NO_STORE })
  }

  const sessionId = (await cookies()).get('session_id')?.value
  if (!sessionId) {
    return NextResponse.json({ error: 'Not signed in' }, { status: 401, headers: NO_STORE })
  }

  try {
    const result = await applyStayChoice(sessionId, body.stay)
    if (!result) {
      return NextResponse.json(
        { error: 'This sign-in can no longer be changed' },
        { status: 409, headers: NO_STORE },
      )
    }
    const response = NextResponse.json({ success: true }, { headers: NO_STORE })
    // "No" drops Max-Age, which makes it a cookie the browser forgets on close.
    response.cookies.set(
      'session_id',
      sessionId,
      getAuthCookieOptions(body.stay ? { maxAge: result.secondsLeft } : {}, request),
    )
    applyAuthUidCookie(response, result.userId, request, body.stay ? result.secondsLeft : null)
    return response
  } catch (err) {
    console.error('[stay-signed-in] update failed:', err)
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500, headers: NO_STORE })
  }
}
