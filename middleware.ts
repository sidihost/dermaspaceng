import { NextRequest, NextResponse } from 'next/server'
import { neon } from '@neondatabase/serverless'
import { isDatabaseConfigured } from '@/lib/db'
import { getClientReadableCookieOptions } from '@/lib/cookie-options'
import { aliasFor } from '@/lib/reserved-usernames'
import { inspectRequest } from '@/lib/firewall'
import { isOnboardingGatedPath, shouldRequireProfileCompletion } from '@/lib/auth-onboarding'
import {
  isGeoBlockExemptApiPath,
  lookupCountryByIp,
  normalizeCountryCode,
} from '@/lib/geo-blocking'
import { ipInRanges, isAlwaysOpenPath, resolveVisitor, visitorHeaders } from '@/lib/access-blocks'
import { getActiveBlocks } from '@/lib/access-gate'

// Supported countries with their currencies
const SUPPORTED_COUNTRIES: Record<string, { currency: string; symbol: string; name: string }> = {
  NG: { currency: 'NGN', symbol: '₦', name: 'Nigeria' },
  GB: { currency: 'GBP', symbol: '£', name: 'United Kingdom' },
  US: { currency: 'USD', symbol: '$', name: 'United States' },
  AE: { currency: 'AED', symbol: 'د.إ', name: 'UAE' },
  GH: { currency: 'GHS', symbol: '₵', name: 'Ghana' },
  ZA: { currency: 'ZAR', symbol: 'R', name: 'South Africa' },
}

// ---------------------------------------------------------------------------
// Maintenance-mode gate
//
// On every navigation request we ask the database whether the
// `maintenance.enabled` flag is set. The DB query is cached at module
// scope for 5s so we don't hammer Neon on every page load — even on a
// busy day this is a single round-trip every few seconds per edge
// instance. When the flag is off, the cache returns false instantly.
//
// Admins are exempt: they can keep working through the dashboard and
// the admin console while the public site is locked. We identify
// admins by reading their `session_id` cookie and joining sessions →
// users in one query.
// ---------------------------------------------------------------------------

interface MaintenanceCacheEntry {
  enabled: boolean
  expiresAt: number
}
let maintenanceCache: MaintenanceCacheEntry | null = null
const MAINTENANCE_CACHE_TTL_MS = 5_000

async function isMaintenanceEnabled(): Promise<boolean> {
  // Local/preview development bypass: the flag lives in the shared
  // production database, so without this a dev preview would be
  // locked out whenever the live site is under maintenance.
  if (process.env.NODE_ENV === 'development') return false
  if (!isDatabaseConfigured(process.env.DATABASE_URL)) return false
  if (maintenanceCache && maintenanceCache.expiresAt > Date.now()) {
    return maintenanceCache.enabled
  }
  try {
    const sql = neon(process.env.DATABASE_URL!)
    const rows = await sql`SELECT value FROM app_settings WHERE key = 'maintenance' LIMIT 1`
    const value = rows[0]?.value as { enabled?: boolean } | undefined
    const enabled = value?.enabled === true
    maintenanceCache = {
      enabled,
      expiresAt: Date.now() + MAINTENANCE_CACHE_TTL_MS,
    }
    return enabled
  } catch (err) {
    console.warn('[middleware] maintenance lookup failed:', err)
    return false
  }
}

// Cache the role lookup briefly per session id so a logged-in admin
// browsing pages while maintenance is active doesn't trigger a DB
// round-trip per page. 30s is plenty — the cost of a stale "admin"
// label for half a minute is acceptable; if we cared, we could
// invalidate on logout, but session deletion is rare and the worst
// case is "an admin who just logged out can still see the site for
// 30s after logout", which is fine.
interface RoleCacheEntry {
  role: string
  expiresAt: number
}
const roleCache = new Map<string, RoleCacheEntry>()
const ROLE_CACHE_TTL_MS = 30_000

async function getSessionRole(sessionId: string): Promise<string | null> {
  if (!isDatabaseConfigured(process.env.DATABASE_URL)) return null
  const cached = roleCache.get(sessionId)
  if (cached && cached.expiresAt > Date.now()) {
    return cached.role
  }
  try {
    const sql = neon(process.env.DATABASE_URL!)
    const rows = await sql`
      SELECT u.role
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.id = ${sessionId} AND s.expires_at > NOW()
      LIMIT 1
    `
    const role = (rows[0]?.role as string | undefined) ?? null
    if (role) {
      roleCache.set(sessionId, { role, expiresAt: Date.now() + ROLE_CACHE_TTL_MS })
    }
    return role
  } catch (err) {
    console.warn('[middleware] role lookup failed:', err)
    return null
  }
}

async function needsOnboardingCompletion(sessionId: string): Promise<boolean> {
  if (!isDatabaseConfigured(process.env.DATABASE_URL)) return false
  try {
    const sql = neon(process.env.DATABASE_URL!)
    const rows = await sql`
      SELECT to_jsonb(u) AS u_json
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.id = ${sessionId} AND s.expires_at > NOW()
      LIMIT 1
    `
    const rawJson = rows[0]?.u_json
    const u =
      typeof rawJson === 'string'
        ? (JSON.parse(rawJson) as Record<string, unknown>)
        : rawJson && typeof rawJson === 'object'
          ? (rawJson as Record<string, unknown>)
          : null
    if (!u || u.is_active === false) return false
    return shouldRequireProfileCompletion({
      role: typeof u.role === 'string' ? u.role : null,
      profileComplete: u.profile_complete === true,
      hasSocialAuth: Boolean(u.google_id || u.microsoft_id || u.x_id),
      email: typeof u.email === 'string' ? u.email : null,
    })
  } catch (err) {
    console.warn('[middleware] onboarding lookup failed:', err)
    return false
  }
}

// Routes that stay reachable even while maintenance is enabled. We
// keep the admin surface open (so admins can flip the flag back off
// from a phone) and the public auth screens (so an admin who isn't
// signed in yet can still log in and toggle).
function isMaintenanceExempt(pathname: string): boolean {
  return (
    pathname === '/maintenance' ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/signin') ||
    pathname.startsWith('/signup') ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password') ||
    pathname.startsWith('/appeal') ||
    pathname.startsWith('/blocked') ||
    // Static + framework — already excluded by the matcher below, but
    // listing them here makes the intent explicit and protects us if
    // the matcher ever loosens.
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api')
  )
}

const IP_BLOCKED_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Access blocked | Dermaspace</title></head><body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#fff;color:#111827;font-family:'Lexend Deca',system-ui,sans-serif"><main style="max-width:26rem;padding:1.5rem;text-align:center"><h1 style="font-size:1.5rem;margin:0 0 .75rem">Access blocked</h1><p style="margin:0;line-height:1.6;color:#4b5563">You can’t open Dermaspace from this connection. If you think this is a mistake, email <a style="color:#7B2D8E" href="mailto:info@dermaspaceng.com">info@dermaspaceng.com</a>.</p></main></body></html>`

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // -----------------------------------------------------------------
  // Application firewall — runs BEFORE every other middleware step
  // so a malicious request never gets to set cookies, hit the
  // maintenance gate, or trigger our DB role lookup. Pure / sync,
  // so even legitimate hot paths only pay ~µs in regex evaluation.
  // -----------------------------------------------------------------
  const verdict = inspectRequest(request)
  if (!verdict.allow && 'reason' in verdict) {
    // Fire-and-forget record into the firewall_blocks log so the
    // admin Security Log section has something to render. We
    // intentionally don't AWAIT this — the 403 response should
    // ship instantly, and a missed log entry is far cheaper than
    // adding 50ms of latency to a request we're already rejecting.
    // The dedupe trigger in 610-firewall-blocks.sql keeps repeat
    // probes from the same IP from filling the table.
    if (isDatabaseConfigured(process.env.DATABASE_URL)) {
      const ip =
        request.headers.get('x-real-ip') ||
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        '0.0.0.0'
      const ua = (request.headers.get('user-agent') || '').slice(0, 500)
      const path = pathname.slice(0, 500)
      const reqGeo = (request as NextRequest & { geo?: { country?: string } }).geo?.country
      try {
        const sql = neon(process.env.DATABASE_URL!)
        // Column names match scripts/610-firewall-blocks.sql:
        // ip (TEXT), reason (TEXT), path, method, user_agent,
        // status_code, country, blocked_at (defaults to NOW()).
        void sql`
          INSERT INTO firewall_blocks
            (ip, user_agent, method, path, reason, status_code, country)
          VALUES (
            ${ip},
            ${ua},
            ${request.method},
            ${path},
            ${verdict.reason},
            ${verdict.status},
            ${reqGeo || request.headers.get('x-vercel-ip-country') || null}
          )
        `.catch((err) => console.warn('[middleware] firewall log insert failed:', err))
      } catch (err) {
        console.warn('[middleware] firewall log skipped:', err)
      }
    }
    return new NextResponse(
      JSON.stringify({ error: 'Forbidden' }),
      {
        status: verdict.status,
        headers: {
          'Content-Type': 'application/json',
          // Tell well-behaved scanners not to retry. Doesn't deter
          // attackers but cuts noise from real crawlers that
          // accidentally matched a pattern.
          'X-Robots-Tag': 'noindex',
        },
      },
    )
  }

  // Resolve visitor country from Vercel / Cloudflare / CloudFront / GCP geo
  // headers first; if the host proxy (e.g. Cloud Run) does not inject a geo
  // header, fall back to a cached public-IP lookup from `x-forwarded-for` so
  // VPN switches and geo-blocking work accurately on every host.
  const requestGeoCountry = (request as NextRequest & { geo?: { country?: string } }).geo?.country
  const visitor = resolveVisitor(request.headers, requestGeoCountry)
  const clientIp = visitor.ip
  let detectedCountry = visitor.country
  const blocks = await getActiveBlocks()

  // IP addresses an admin has blocked. Signed service calls (payments, mail,
  // schedules) stay open so a mistaken block can never stop a payment.
  if (!isAlwaysOpenPath(pathname) && ipInRanges(clientIp, blocks.ips)) {
    const headers = { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' }
    if (pathname.startsWith('/api')) {
      return NextResponse.json({ error: 'Access blocked.' }, { status: 403, headers })
    }
    return new NextResponse(IP_BLOCKED_PAGE, {
      status: 403,
      headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
    })
  }

  if (!detectedCountry && clientIp) {
    const cookieIp = request.cookies.get('geo_ip')?.value?.trim()
    const cookieCountry = normalizeCountryCode(request.cookies.get('geo_country')?.value)
    const cookieDetected = request.cookies.get('geo_detected')?.value === '1'
    if (cookieDetected && cookieIp === clientIp && cookieCountry) {
      detectedCountry = cookieCountry
    } else {
      detectedCountry = await lookupCountryByIp(clientIp)
    }
  }

  const blockedRegion = !!detectedCountry && blocks.countries.includes(detectedCountry)

  if (blockedRegion) {
    if (pathname.startsWith('/api')) {
      if (!isGeoBlockExemptApiPath(pathname)) {
        return new NextResponse(
          JSON.stringify({
            error: 'Dermaspace is not available in your region.',
          }),
          {
            status: 451,
            headers: {
              'Content-Type': 'application/json',
              'X-Robots-Tag': 'noindex',
            },
          },
        )
      }
    } else if (
      !pathname.startsWith('/_next') &&
      !pathname.startsWith('/blocked') &&
      !pathname.includes('.') &&
      pathname !== '/favicon.ico'
    ) {
      return NextResponse.redirect(new URL('/blocked', request.url), 307)
    }
  }

  // Behind Cloudflare, routes must see the visitor's address, not Cloudflare's.
  const corrected = visitorHeaders(request.headers, visitor)
  const pass = () =>
    corrected ? NextResponse.next({ request: { headers: corrected } }) : NextResponse.next()

  // Skip the rest of the middleware for API routes, static files,
  // and asset paths. The firewall and geo-block above still covered them.
  if (
    pathname.startsWith('/api') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/blocked') ||
    pathname.includes('.') ||
    pathname === '/favicon.ico'
  ) {
    return pass()
  }

  // Legacy /appeal/staff links → unified /appeal portal (the backend
  // automatically detects staff/admin/client roles from the token or DB).
  if (pathname === '/appeal/staff' || pathname.startsWith('/appeal/staff/')) {
    const url = new URL('/appeal', request.url)
    url.search = request.nextUrl.search
    return NextResponse.redirect(url, 308)
  }

  // Redirect well-known aliases to their canonical routes BEFORE the
  // catch-all `app/[username]/page.tsx` gets a chance to swallow them.
  // Example: `/register` → `/signup`, `/login` → `/signin`. We use 308
  // (Permanent Redirect) so Google updates its index — old crawl
  // results pointing at `/register` will eventually drop in favour of
  // `/signup`. Anything below the first segment (e.g. `/register/foo`)
  // is also redirected to the canonical root, since none of the
  // aliased pages have nested children.
  if (pathname !== '/') {
    const firstSegment = pathname.split('/')[1] ?? ''
    const target = aliasFor(firstSegment)
    if (target) {
      // Preserve the query string so we don't strip useful params
      // (e.g. `?ref=newsletter` from a marketing email landing on
      // `/register?ref=newsletter`).
      const url = new URL(target, request.url)
      url.search = request.nextUrl.search
      return NextResponse.redirect(url, 308)
    }
  }

  const country = detectedCountry || 'NG'

  // Maintenance gate — runs after geo-blocking so an admin in a
  // blocked country still hits /blocked first (which is the policy
  // we want — geo block is unconditional).
  if (!isMaintenanceExempt(pathname) && (await isMaintenanceEnabled())) {
    const sessionId = request.cookies.get('session_id')?.value
    const role = sessionId ? await getSessionRole(sessionId) : null
    if (role !== 'admin') {
      return NextResponse.redirect(new URL('/maintenance', request.url))
    }
  }

  // Onboarding persistence gate — if an authenticated user started via a
  // social provider (Google, Microsoft, or X) and moved away or closed the
  // tab before submitting /complete-profile, keep routing them back to
  // /complete-profile whenever they visit dashboard, auth, or booking routes.
  if (isOnboardingGatedPath(pathname)) {
    const sessionId = request.cookies.get('session_id')?.value
    if (sessionId && (await needsOnboardingCompletion(sessionId))) {
      return NextResponse.redirect(new URL('/complete-profile', request.url), 307)
    }
  }

  // Set geo cookies for client-side access
  const response = pass()

  const countryData = SUPPORTED_COUNTRIES[country] || SUPPORTED_COUNTRIES['NG']
  const cookieOpts = getClientReadableCookieOptions(
    { maxAge: 60 * 60 * 24 },
    request,
  )

  response.cookies.set('geo_country', country, cookieOpts)
  response.cookies.set('geo_currency', countryData.currency, cookieOpts)
  response.cookies.set('geo_country_name', countryData.name, cookieOpts)
  response.cookies.set('geo_detected', detectedCountry ? '1' : '0', cookieOpts)
  if (clientIp) {
    response.cookies.set('geo_ip', clientIp, cookieOpts)
  }

  return response
}

export const config = {
  matcher: [
    /*
     * Match all request paths except framework assets. We DO include
     * `/api/*` so the firewall screens API hits too (it short-circuits
     * with `NextResponse.next()` for any non-firewall logic). Skipping
     * `/api` here would let scanners hammer route handlers without
     * ever being inspected.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)',
  ],
}
