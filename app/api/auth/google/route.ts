import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { getAppOrigin } from '@/lib/x-oauth'
import { sanitizeSafeInternalPath } from '@/lib/auth-onboarding'
import { getAuthCookieOptions } from '@/lib/cookie-options'
import { setJson } from '@/lib/redis'

export async function GET(request: NextRequest) {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const appOrigin = getAppOrigin(request)
  const redirectUri = `${appOrigin}/api/auth/google/callback`

  if (!clientId) {
    return NextResponse.redirect(`${appOrigin}/signin?error=google_not_configured`)
  }

  const rawRedirect =
    request.nextUrl.searchParams.get('redirect') ||
    request.nextUrl.searchParams.get('next')
  const redirectTo = rawRedirect
    ? sanitizeSafeInternalPath(rawRedirect, '') || undefined
    : undefined

  const state = crypto.randomBytes(16).toString('hex')
  await setJson(`google_oauth:${state}`, { redirectTo }, 600).catch(() => {})

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'offline',
    prompt: 'select_account',
    state,
  })
  const googleAuthUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`

  const response = NextResponse.redirect(googleAuthUrl)
  response.cookies.set(
    'google_oauth_state',
    JSON.stringify({ state, redirectTo }),
    getAuthCookieOptions({ maxAge: 600 }, request),
  )
  response.headers.set('Cache-Control', 'no-store')
  return response
}
