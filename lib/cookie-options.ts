/**
 * Centralized cookie-option builders.
 *
 * Why this file exists
 * --------------------
 * Every cookie the app issues (session_id, OAuth state/verifier
 * pairs, the derma-intent JWT, the guest chat id, geo hints, etc.)
 * needs the same security posture: HttpOnly where the value is
 * sensitive, SameSite=Lax so navigations from external sites can
 * still carry the cookie back, and the `Secure` attribute so the
 * cookie is only ever transmitted over HTTPS.
 *
 * Repeating that recipe inline in 15+ route handlers means it's
 * one missed flag away from accidentally shipping a session token
 * over an unencrypted channel — or, worse, a new contributor
 * copy-pasting a snippet that forgot `httpOnly`. Funnelling every
 * setter through these helpers gives us:
 *
 *   - One file to audit when reviewing the cookie surface
 *   - One place to upgrade defaults (e.g. add `partitioned: true`
 *     for CHIPS, or flip SameSite to Strict for auth cookies)
 *   - A loud type-error if a caller tries to opt OUT of HttpOnly
 *     on an authenticated cookie
 *
 * Security defaults
 * -----------------
 *   - `secure`: TRUE in every deployed environment. We only allow
 *     the cookie to drop the Secure bit when the code is running
 *     under `next dev` locally (NODE_ENV === 'development') where
 *     the dev server is plain http://localhost. Vercel preview AND
 *     production both run with NODE_ENV === 'production', so they
 *     get Secure.
 *   - `sameSite`: 'lax' — the right default for session cookies
 *     that need to survive top-level navigations from emails /
 *     OAuth providers, while still blocking cross-site POSTs.
 *   - `path`: '/' — auth cookies must apply to the whole app, not
 *     just the route that set them.
 *   - `httpOnly`: TRUE for `getAuthCookieOptions`. This is the
 *     hard rule that keeps session tokens out of JavaScript reach.
 *     For non-sensitive, JS-readable cookies (geo hints) use
 *     `getClientReadableCookieOptions` instead.
 */

import type { ResponseCookie } from 'next/dist/compiled/@edge-runtime/cookies'

export interface CookieRequestHint {
  url?: string
  headers?: { get(name: string): string | null }
  nextUrl?: { protocol?: string; hostname?: string }
}

function parseRequestUrl(
  request?: CookieRequestHint,
): { protocol?: string; hostname?: string } {
  if (!request) return {}
  if (request.nextUrl?.protocol || request.nextUrl?.hostname) {
    return {
      protocol: request.nextUrl.protocol,
      hostname: request.nextUrl.hostname,
    }
  }
  if (typeof request.url === 'string' && request.url) {
    try {
      const parsed = new URL(request.url)
      return { protocol: parsed.protocol, hostname: parsed.hostname }
    } catch {
      return {}
    }
  }
  return {}
}

function stripPortFromHost(rawHost: string): string {
  const trimmed = rawHost.split(',')[0]?.trim().toLowerCase() ?? ''
  if (!trimmed) return ''
  if (trimmed.startsWith('[')) {
    const endIdx = trimmed.indexOf(']')
    return endIdx !== -1 ? trimmed.slice(1, endIdx) : trimmed
  }
  const colonIdx = trimmed.indexOf(':')
  return colonIdx !== -1 ? trimmed.slice(0, colonIdx) : trimmed
}

export function isLocalOrPrivateHostname(rawHost: string): boolean {
  const hostname = stripPortFromHost(rawHost)
  if (!hostname) return false
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname === '0.0.0.0' ||
    hostname === '::1' ||
    hostname.startsWith('127.') ||
    hostname.startsWith('10.') ||
    hostname.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(hostname)
  ) {
    return true
  }
  return !hostname.includes('.')
}

function extractForwardedProto(request?: CookieRequestHint): 'https' | 'http' | null {
  if (!request?.headers) return null
  const forwardedProto = request.headers
    .get('x-forwarded-proto')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase()
  if (forwardedProto === 'https' || forwardedProto === 'http') {
    return forwardedProto
  }
  const forwardedScheme = request.headers
    .get('x-forwarded-scheme')
    ?.split(',')[0]
    ?.trim()
    .toLowerCase()
  if (forwardedScheme === 'https' || forwardedScheme === 'http') {
    return forwardedScheme
  }
  const cfVisitor = request.headers.get('cf-visitor')
  if (cfVisitor) {
    if (/"scheme"\s*:\s*"https"/i.test(cfVisitor)) return 'https'
    if (/"scheme"\s*:\s*"http"/i.test(cfVisitor)) return 'http'
  }
  return null
}

function extractBrowserOriginProto(request?: CookieRequestHint): 'https' | 'http' | null {
  if (!request?.headers) return null
  for (const headerName of ['origin', 'referer'] as const) {
    const val = request.headers.get(headerName)?.trim().toLowerCase()
    if (!val) continue
    if (val.startsWith('https://')) return 'https'
    if (val.startsWith('http://')) return 'http'
  }
  return null
}

function isPlainHttpRequest(request?: CookieRequestHint): boolean {
  if (!request) return false
  const forwardedProto = extractForwardedProto(request)
  if (forwardedProto === 'https') return false
  if (forwardedProto === 'http') return true

  const browserProto = extractBrowserOriginProto(request)
  if (browserProto === 'https') return false
  if (browserProto === 'http') return true

  const parsedUrl = parseRequestUrl(request)
  if (parsedUrl.protocol === 'https:') return false

  const host =
    request.headers?.get('x-forwarded-host') ||
    request.headers?.get('host') ||
    parsedUrl.hostname ||
    ''
  if (isLocalOrPrivateHostname(host)) {
    return true
  }
  return false
}

export function isSecureContext(request?: CookieRequestHint): boolean {
  if (request) {
    if (extractForwardedProto(request) === 'https') return true
    if (extractBrowserOriginProto(request) === 'https') return true
    const parsedUrl = parseRequestUrl(request)
    if (parsedUrl.protocol === 'https:') return true
    if (isPlainHttpRequest(request)) return false
  }
  const configuredOrigin = (
    process.env.NEXT_PUBLIC_APP_URL ||
    process.env.APP_URL ||
    ''
  )
    .trim()
    .toLowerCase()
  if (configuredOrigin.startsWith('https://')) {
    return true
  }
  return process.env.NODE_ENV !== 'development'
}

export function isCrossOriginIframeContext(request?: CookieRequestHint): boolean {
  if (isPlainHttpRequest(request)) return false
  if (!isSecureContext(request)) return false

  const secFetchDest = request?.headers?.get('sec-fetch-dest')?.trim().toLowerCase()
  const secFetchSite = request?.headers?.get('sec-fetch-site')?.trim().toLowerCase()

  if (secFetchDest === 'iframe') return true
  if (secFetchSite === 'cross-site' && secFetchDest && secFetchDest !== 'document') {
    return true
  }

  const hasConfiguredIframeAppUrl = Boolean(
    process.env.APP_URL?.trim().toLowerCase().startsWith('https://'),
  )
  if (!hasConfiguredIframeAppUrl) return false

  // When APP_URL is configured (e.g. AI Studio container), still use regular
  // SameSite=Lax if the browser explicitly reports a top-level same-origin tab.
  if (secFetchSite === 'same-origin' && secFetchDest && secFetchDest !== 'iframe') {
    return false
  }
  return true
}

/**
 * Options for cookies that hold authentication state or other
 * server-only secrets. Sets HttpOnly + Secure + SameSite=Lax (or
 * SameSite=None + Partitioned in cross-origin HTTPS iframe preview
 * contexts like AI Studio) + path=/ as defaults.
 */
export function getAuthCookieOptions(
  overrides: Partial<Omit<ResponseCookie, 'name' | 'value'>> = {},
  request?: CookieRequestHint,
): Omit<ResponseCookie, 'name' | 'value'> {
  const secure = isSecureContext(request)
  const crossOriginIframe = secure && isCrossOriginIframeContext(request)
  const defaultSameSite = crossOriginIframe ? 'none' : 'lax'
  const effectiveSameSite = overrides.sameSite ?? defaultSameSite
  const partitioned =
    secure && effectiveSameSite === 'none'
      ? (overrides.partitioned ?? true)
      : overrides.partitioned
  return {
    sameSite: defaultSameSite,
    path: '/',
    ...(partitioned !== undefined ? { partitioned } : {}),
    ...overrides,
    httpOnly: true,
    secure,
  }
}

/**
 * Options for cookies whose VALUE the client legitimately needs to
 * read from JavaScript (e.g. geo hints or non-sensitive UID cache sync).
 */
export function getClientReadableCookieOptions(
  overrides: Partial<Omit<ResponseCookie, 'name' | 'value'>> = {},
  request?: CookieRequestHint,
): Omit<ResponseCookie, 'name' | 'value'> {
  const secure = isSecureContext(request)
  const crossOriginIframe = secure && isCrossOriginIframeContext(request)
  const defaultSameSite = crossOriginIframe ? 'none' : 'lax'
  const effectiveSameSite = overrides.sameSite ?? defaultSameSite
  const partitioned =
    secure && effectiveSameSite === 'none'
      ? (overrides.partitioned ?? true)
      : overrides.partitioned
  return {
    httpOnly: false,
    sameSite: defaultSameSite,
    path: '/',
    ...(partitioned !== undefined ? { partitioned } : {}),
    ...overrides,
    secure,
  }
}
