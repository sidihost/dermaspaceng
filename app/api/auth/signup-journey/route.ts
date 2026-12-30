import { NextResponse } from 'next/server'
import { consentFromCookie } from '@/lib/cookie-consent'
import { rateLimit } from '@/lib/redis'
import { extractClientIpFromHeaders } from '@/lib/geolocation'
import { recordSignupJourneyEvent } from '@/lib/signup-journey'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
}

export async function POST(request: Request) {
  if (!consentFromCookie(request.headers.get('cookie') || '')?.analytics) return new NextResponse(null, { status: 204 })
  try {
    const ip =
      extractClientIpFromHeaders(request.headers) ||
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown'
    const userAgent = request.headers.get('user-agent') || null

    // Generous per-IP limit for normal multi-step signups while preventing spam.
    const rl = await rateLimit('signup:journey:ip', ip, 80, 600)
    if (!rl.ok) {
      return NextResponse.json(
        { success: false, error: 'Too many requests' },
        { status: 429, headers: NO_STORE_HEADERS },
      )
    }

    const rawText = await request.text()
    if (!rawText || rawText.length > 4096) {
      return NextResponse.json(
        { success: false, error: 'Invalid payload' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    let body: Record<string, unknown>
    try {
      body = JSON.parse(rawText)
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid JSON' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    const recorded = await recordSignupJourneyEvent({
      request,
      attemptId: typeof body.attemptId === 'string' ? body.attemptId : null,
      email: typeof body.email === 'string' ? body.email : null,
      fullName: typeof body.fullName === 'string' ? body.fullName : null,
      step: body.step as Parameters<typeof recordSignupJourneyEvent>[0]['step'],
      eventType: body.eventType as Parameters<typeof recordSignupJourneyEvent>[0]['eventType'],
      errorCode: typeof body.errorCode === 'string' ? body.errorCode : null,
      errorMessage: typeof body.errorMessage === 'string' ? body.errorMessage : null,
      metadata:
        body.metadata && typeof body.metadata === 'object'
          ? (body.metadata as Record<string, unknown>)
          : undefined,
      ipAddress: ip !== 'unknown' ? ip : null,
      userAgent,
      clientOnly: true,
    })

    if (!recorded) {
      return NextResponse.json(
        { success: false, error: 'Unsupported signup event' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS })
  } catch (error) {
    console.error('Signup journey endpoint error:', error)
    return NextResponse.json(
      { success: false, error: 'Could not record signup event' },
      { status: 500, headers: NO_STORE_HEADERS },
    )
  }
}
