/**
 * One consent contract for the browser and first-party tracking endpoint.
 * Old accepted/dismissed flags are NOT consent to these disclosed purposes.
 */
export const CONSENT_VERSION = 1
export const CONSENT_MAX_AGE = 180 * 24 * 60 * 60
export const CONSENT_COOKIE = 'ds_consent'
export const CONSENT_STORAGE_KEY = 'ds.cookies.preferences'
export const LEGACY_CONSENT_KEY = 'ds.cookies.consent'
export const CONSENT_CHANGED = 'ds:consent-changed'
export const OPEN_COOKIE_SETTINGS = 'ds:cookie-settings'
export type ConsentPurpose = 'analytics' | 'marketing' | 'device'
export type ConsentChoices = Record<ConsentPurpose, boolean>
export type CookieConsent = ConsentChoices & { version: number; updatedAt: number }
export const NO_OPTIONAL_CONSENT: ConsentChoices = { analytics: false, marketing: false, device: false }

export function parseConsent(value: string | null | undefined, now = Date.now()): CookieConsent | null {
  try {
    const record = JSON.parse(value || '')
    if (!record || record.version !== CONSENT_VERSION ||
        !Number.isFinite(record.updatedAt) || record.updatedAt > now ||
        now - record.updatedAt >= CONSENT_MAX_AGE * 1000 ||
        !(['analytics', 'marketing', 'device'] as const).every(key => typeof record[key] === 'boolean')) return null
    return { version: record.version, updatedAt: record.updatedAt, analytics: record.analytics, marketing: record.marketing, device: record.device }
  } catch { return null }
}

export function consentFromCookie(header: string, now = Date.now()): CookieConsent | null {
  const value = header.split(';').map(part => part.trim()).find(part => part.startsWith(`${CONSENT_COOKIE}=`))
  try { return parseConsent(value ? decodeURIComponent(value.slice(CONSENT_COOKIE.length + 1)) : null, now) }
  catch { return null }
}

export function hasReducedConsent(previous: ConsentChoices, next: ConsentChoices): boolean {
  return (['analytics', 'marketing', 'device'] as const).some(key => previous[key] && !next[key])
}

/** A GTM container or arbitrary script can contain both analytics and ads. */
export function canActivatePlugin(slug: string, kind: string, consent: ConsentChoices): boolean {
  if (['google-analytics', 'microsoft-clarity'].includes(slug)) return consent.analytics
  if (['meta-pixel', 'tiktok-pixel', 'tawk-chat'].includes(slug)) return consent.marketing
  if (slug === 'google-tag-manager' || kind === 'script') return consent.analytics && consent.marketing
  return false
}
