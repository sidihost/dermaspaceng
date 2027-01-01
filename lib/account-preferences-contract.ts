/** Browser-only preferences that may follow an authenticated account. Never tokens. */
export const ACCOUNT_PREFERENCE_KEYS = [
  'derma-live-voice', 'derma-live-hint-seen', 'derma-ai-speech-lang',
  'derma-ai-prefs', 'derma-ai-permissions', 'derma-account-consent',
  'derma-ai-memories', 'ds.geo.manual_country', 'dermaspace-dismissed-banners',
] as const

const staticKeys = new Set<string>(ACCOUNT_PREFERENCE_KEYS)
export const MAX_PREFERENCE_BODY_BYTES = 64 * 1024
export type PreferenceEntries = Record<string, { value: string | null; updatedAt: number }>

export function isAccountPreferenceKey(key: string): boolean {
  if (key.length > 160) return false
  return staticKeys.has(key) ||
    /^feature-intro:[A-Za-z0-9_.:-]{1,100}$/.test(key) ||
    /^ds_(?:bday|xmas|ny)_seen_[A-Za-z0-9_-]{1,100}_\d{4}$/.test(key)
}

export function parsePreferenceEntries(input: unknown, now = Date.now()): PreferenceEntries | null {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      !Number.isSafeInteger(now) || now < 0) return null
  const pairs = Object.entries(input)
  if (pairs.length > 100) return null
  const result: PreferenceEntries = {}
  try {
    if (new TextEncoder().encode(JSON.stringify(input)).byteLength > MAX_PREFERENCE_BODY_BYTES) return null
    for (const [key, entry] of pairs) {
      if (!isAccountPreferenceKey(key) || !entry || typeof entry !== 'object' || Array.isArray(entry)) return null
      const { value, updatedAt } = entry
      if (Object.keys(entry).length !== 2 ||
          (value !== null && typeof value !== 'string') ||
          (typeof value === 'string' && new TextEncoder().encode(value).byteLength > 16 * 1024) ||
          !Number.isSafeInteger(updatedAt) || updatedAt < 0 || updatedAt > now) return null
      result[key] = { value, updatedAt }
    }
    return result
  } catch { return null }
}
