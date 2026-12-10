import { NextRequest, NextResponse } from 'next/server'
import crypto from 'crypto'
import { getAppOrigin } from '@/lib/x-oauth'
import { sanitizeSafeInternalPath } from '@/lib/auth-onboarding'
import { getAuthCookieOptions } from '@/lib/cookie-options'
import { setJson } from '@/lib/redis'

// Kicks off the Microsoft OAuth 2.0 / OpenID Connect flow.
// We use the v2.0 endpoint with the "common" tenant by default so
// both personal Microsoft accounts and Azure AD work accounts can
// sign in. Set MICROSOFT_TENANT_ID to a specific tenant GUID (or
// "organizations" / "consumers") to restrict.
export async function GET(request: NextRequest) {
  const clientId = process.env.MICROSOFT_CLIENT_ID
  const tenant = process.env.MICROSOFT_TENANT_ID || 'common'
  const appOrigin = getAppOrigin(request)
  const redirectUri = `${appOrigin}/api/auth/microsoft/callback`

  if (!clientId) {
    return NextResponse.redirect(
      `${appOrigin}/signin?error=microsoft_not_configured`
    )
  }

  const rawRedirect =
    request.nextUrl.searchParams.get('redirect') ||
    request.nextUrl.searchParams.get('next')
  const redirectTo = rawRedirect
    ? sanitizeSafeInternalPath(rawRedirect, '') || undefined
    : undefined

  const state = crypto.randomBytes(16).toString('hex')
  await setJson(`ms_oauth:${state}`, { redirectTo }, 600).catch(() => {})

  // openid + profile + email gives us the id_token claims; User.Read
  // lets us call Microsoft Graph /me for the canonical profile +
  // (best-effort) avatar. offline_access keeps a refresh token, mirroring
  // the Google flow even though we don't use it yet.
  // response_mode=query keeps the callback a normal GET like Google's,
  // and prompt=select_account makes account switching obvious instead
  // of silently re-using whatever Microsoft session the browser has.
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    response_mode: 'query',
    scope: 'openid profile email User.Read offline_access',
    prompt: 'select_account',
    state,
  })

  const authUrl = `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize?${params.toString()}`

  const response = NextResponse.redirect(authUrl)
  response.cookies.set(
    'ms_oauth_state',
    JSON.stringify({ state, redirectTo }),
    getAuthCookieOptions({ maxAge: 600 }, request),
  )
  response.headers.set('Cache-Control', 'no-store')
  return response
}
