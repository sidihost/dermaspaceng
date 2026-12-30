import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { sendTestPush } from '@/lib/push'
import { isUserPushAllowed } from '@/lib/push-preferences'
import { isPreviewDeploymentEnv, isServiceWorkerAllowedOrigin, isValidWebPushEndpoint } from '@/lib/push-origin'

export async function POST(request: NextRequest) {
  const headers = { 'Cache-Control': 'no-store' }
  const user = await getCurrentUser()
  if (!user) return NextResponse.json({ error: 'Sign in to test this browser.' }, { status: 401, headers })
  const origin = request.headers.get('origin')
  if (isPreviewDeploymentEnv() || !origin || origin !== request.nextUrl.origin ||
    !isServiceWorkerAllowedOrigin(origin, { configuredAppUrl: process.env.NEXT_PUBLIC_APP_URL, allowLocalhost: true })) {
    return NextResponse.json({ error: 'Open the canonical site to test browser push; previews and cross-site requests are blocked.' }, { status: 403, headers })
  }
  try {
    const { endpoint } = await request.json()
    if (typeof endpoint !== 'string' || !isValidWebPushEndpoint(endpoint)) {
      return NextResponse.json({ error: 'A valid saved browser endpoint is required.' }, { status: 400, headers })
    }
    if (!(await isUserPushAllowed(user.id))) {
      return NextResponse.json({ error: 'Push is disabled by the site feature flag or your saved notification preferences. Enable push preferences first.' }, { status: 409, headers })
    }
    const result = await sendTestPush(user.id, endpoint)
    return NextResponse.json(result, { status: result.ok ? 200 : 422, headers })
  } catch {
    return NextResponse.json({ error: 'Could not test this browser. Check device storage and server logs, then reconnect.' }, { status: 500, headers })
  }
}
