'use client'

import { isAccountPreferenceKey, parsePreferenceEntries, type PreferenceEntries } from '@/lib/account-preferences-contract'
import { CONSENT_COOKIE, CONSENT_MAX_AGE, consentFromCookie, parseConsent, type CookieConsent } from '@/lib/cookie-consent'

const CACHE_PREFIX = 'ds.account-preferences.v1:'
const OWNER_KEY = 'ds.account-preferences.owner'
const CONSENT_OWNER = 'ds.cookies.owner'
const OWNER_COOKIE = 'ds_consent_account'
let owner: string | null = null
let entries: PreferenceEntries = {}
let generation = 0
let queue: Promise<unknown> = Promise.resolve()
export function hasActiveAccountPreferences(): boolean { return owner !== null }
export function prepareBrowserConsent() {
  // Signed-in consumers mount only after activate(). A visitor must not use
  // the cookie left by a session that expired while this browser was closed.
  if (!owner && (read(OWNER_KEY) || read(CONSENT_OWNER) || consentCookieOwner())) deactivateAccountPreferences()
}

function storage(): Storage | null {
  try { return typeof window === 'undefined' ? null : window.localStorage } catch { return null }
}
function read(key: string): string | null { try { return storage()?.getItem(key) ?? null } catch { return null } }
function write(key: string, value: string) { try { storage()?.setItem(key, value) } catch { /* memory still works */ } }
function remove(key: string) { try { storage()?.removeItem(key) } catch { /* restricted storage */ } }
function consentCookieOwner(): string | null {
  if (typeof document === 'undefined') return null
  const value = document.cookie.split(';').map(part => part.trim()).find(part => part.startsWith(OWNER_COOKIE + '='))
  try { return value ? decodeURIComponent(value.slice(OWNER_COOKIE.length + 1)) : null } catch { return null }
}
function markConsentOwner(userId: string) {
  write(CONSENT_OWNER, userId)
  document.cookie = `${OWNER_COOKIE}=${encodeURIComponent(userId)}; Path=/; Max-Age=${CONSENT_MAX_AGE}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`
}
function cache() { if (owner) write(CACHE_PREFIX + owner, JSON.stringify(entries)) }
function cacheConsent(consent: CookieConsent | null) {
  if (owner && consent) write(CACHE_PREFIX + owner + ':consent', JSON.stringify(consent))
}
function cachedEntries(userId: string): PreferenceEntries {
  try { return parsePreferenceEntries(JSON.parse(read(CACHE_PREFIX + userId) || '{}')) || {} }
  catch { return {} }
}

export function mergePreferenceEntries(local: PreferenceEntries, remote: PreferenceEntries): PreferenceEntries {
  const result = { ...remote }
  for (const [key, entry] of Object.entries(local)) {
    if (!result[key] || entry.updatedAt > result[key].updatedAt) result[key] = entry
  }
  return result
}

/** Equal-time conflicts fail closed rather than silently restoring a grant. */
export function newestConsent(a: CookieConsent | null, b: CookieConsent | null): CookieConsent | null {
  if (!a) return b
  if (!b) return a
  if (a.updatedAt !== b.updatedAt) return a.updatedAt > b.updatedAt ? a : b
  return { ...a, analytics: a.analytics && b.analytics, marketing: a.marketing && b.marketing, device: a.device && b.device }
}

export function installConsent(consent: CookieConsent | null) {
  if (typeof document === 'undefined') return
  const age = consent ? Math.max(0, Math.floor((consent.updatedAt + CONSENT_MAX_AGE * 1000 - Date.now()) / 1000)) : 0
  document.cookie = `${CONSENT_COOKIE}=${consent ? encodeURIComponent(JSON.stringify(consent)) : ''}; Path=/; Max-Age=${age}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`
}

function clearConsent() {
  installConsent(null)
  remove('ds.cookies.preferences')
  remove('ds.cookies.consent')
  remove(CONSENT_OWNER)
  document.cookie = `${OWNER_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`
}
function clearAccountCookieCaches() {
  document.cookie = 'user_selected_country=; Path=/; Max-Age=0; SameSite=Lax'
  remove('derma-ai-pending-notice')
}

/** Synchronous teardown also runs before the logout route's hard navigation. */
export function deactivateAccountPreferences() {
  const hadOwner = owner || read(OWNER_KEY) || read(CONSENT_OWNER) || consentCookieOwner()
  generation++
  owner = null
  entries = {}
  if (hadOwner) { clearConsent(); clearAccountCookieCaches() }
  remove(OWNER_KEY)
}

async function request(userId: string, payload?: { entries?: PreferenceEntries; consent?: CookieConsent }, signal?: AbortSignal) {
  const res = await fetch('/api/user/browser-preferences', {
    method: payload ? 'PATCH' : 'GET',
    credentials: 'include', cache: 'no-store', signal: signal || AbortSignal.timeout(5000),
    ...(payload ? {
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, ...payload }), keepalive: true,
    } : {}),
  })
  if (!res.ok) throw new Error('Account preferences unavailable')
  const data = await res.json()
  if (data.userId !== userId) throw new Error('Account changed')
  return data
}

function enqueue(payload: { entries?: PreferenceEntries; consent?: CookieConsent }) {
  const userId = owner
  const run = generation
  if (!userId) return Promise.resolve()
  // Serialize writes, retaining per-key timestamps. Failed writes remain in the
  // scoped cache and are retried on reconnect / next hydration.
  queue = queue.catch(() => {}).then(async () => {
    if (owner !== userId || run !== generation) return
    const data = await request(userId, payload)
    if (owner !== userId || run !== generation) return
    const remote = parsePreferenceEntries(data.entries)
    if (remote) { applyEntries(mergePreferenceEntries(entries, remote)); cache() }
    const before = consentFromCookie(document.cookie)
    const selected = newestConsent(before, parseConsent(JSON.stringify(data.consent)))
    if (JSON.stringify(before) !== JSON.stringify(selected)) {
      installConsent(selected)
      cacheConsent(selected)
      window.dispatchEvent(new Event('ds:consent-changed'))
    }
  }).catch(() => { /* browser fallback, no false claim of database success */ })
  return queue
}

export function persistAccountConsent(consent: CookieConsent): Promise<unknown> {
  if (owner) markConsentOwner(owner)
  cacheConsent(consent)
  return enqueue({ consent })
}

const SENSITIVE_LEGACY = new Set(['derma-account-consent', 'derma-ai-permissions', 'derma-ai-memories'])

/** Hydrate before preference consumers mount, never borrow another account's
 * unscoped values. Legacy grants/memories have no provable owner: quarantine,
 * rather than uploading private facts or enabling access for the next person.
 */
export async function activateAccountPreferences(userId: string, signal?: AbortSignal) {
  const previous = owner || read(OWNER_KEY) || read(CONSENT_OWNER) || consentCookieOwner()
  if (previous && previous !== userId) {
    clearConsent()
    clearAccountCookieCaches()
  }
  const firstClaim = !previous
  generation++
  const run = generation
  queue = Promise.resolve() // a previous login's pending request cannot block this one
  owner = userId
  write(OWNER_KEY, userId)
  entries = cachedEntries(userId)
  const browserConsent = newestConsent(consentFromCookie(document.cookie), parseConsent(read(CACHE_PREFIX + userId + ':consent')))
  installConsent(browserConsent)
  if (browserConsent) markConsentOwner(userId)

  const store = storage()
  if (store) {
    const legacyKeys: string[] = []
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i)
      if (key && isAccountPreferenceKey(key)) legacyKeys.push(key)
    }
    const quarantine: Record<string, string> = {}
    for (const key of legacyKeys) {
      const celebrationOwner = key.match(/^ds_(?:bday|xmas|ny)_seen_(.+)_\d{4}$/)?.[1]
      // These older flags already name an owner. Never upload another
      // person's (or the anonymous bucket's) seen history into this account.
      if (celebrationOwner && celebrationOwner !== userId.replace(/[^A-Za-z0-9_-]/g, '')) continue
      const value = read(key)
      if ((firstClaim || celebrationOwner) && value !== null) {
        if (SENSITIVE_LEGACY.has(key)) quarantine[key] = value
        else if (!entries[key]) entries[key] = { value, updatedAt: 1 }
      }
      remove(key)
    }
    if (Object.keys(quarantine).length) write('ds.preferences.unattributed.v1', JSON.stringify(quarantine))
  }
  cache()
  try {
    const data = await request(userId, undefined, signal)
    if (owner !== userId || generation !== run) return
    const remote = parsePreferenceEntries(data.entries) || {}
    // Existing database settings beat an undated legacy-browser import.
    const cached = cachedEntries(userId)
    entries = mergePreferenceEntries(cached, remote)
    const selected = newestConsent(browserConsent, parseConsent(JSON.stringify(data.consent)))
    installConsent(selected)
    cacheConsent(selected)
    if (selected) markConsentOwner(userId)
    cache()
    void enqueue({ entries, ...(selected ? { consent: selected } : {}) })
  } catch { /* migration not applied / offline: scoped browser fallback */ }
}

export function startAccountPreferenceSync(): () => void {
  const onStorage = (event: StorageEvent) => {
    if (!owner || event.key !== CACHE_PREFIX + owner) return
    applyEntries(mergePreferenceEntries(entries, cachedEntries(owner)))
  }
  const retry = () => {
    if (!owner) return
    const consent = consentFromCookie(document.cookie)
    void enqueue({ entries, ...(consent ? { consent } : {}) })
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener('online', retry)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('online', retry)
  }
}

function applyEntries(next: PreferenceEntries) {
  const previous = entries
  entries = next
  for (const [key, entry] of Object.entries(entries)) {
    if (entry.value !== previous[key]?.value) {
      window.dispatchEvent(new StorageEvent('storage', { key, newValue: entry.value }))
    }
  }
}

/** Existing synchronous consumers retain their interface. Signed-in data is
 * account-scoped locally and written through to authenticated Postgres APIs.
 * Device/draft keys deliberately pass through unchanged.
 */
export const preferenceStorage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'> = {
  getItem(key) {
    return owner && isAccountPreferenceKey(key) ? entries[key]?.value ?? null : read(key)
  },
  setItem(key, value) {
    if (!owner || !isAccountPreferenceKey(key)) { write(key, value); return }
    if (entries[key]?.value === value) return
    const entry = { value, updatedAt: Date.now() }
    entries = { ...entries, [key]: entry }
    cache()
    void enqueue({ entries: { [key]: entry } })
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: value }))
  },
  removeItem(key) {
    if (!owner || !isAccountPreferenceKey(key)) { remove(key); return }
    if (entries[key]?.value === null) return
    const entry = { value: null, updatedAt: Date.now() }
    entries = { ...entries, [key]: entry }
    cache()
    void enqueue({ entries: { [key]: entry } })
    window.dispatchEvent(new StorageEvent('storage', { key, newValue: null }))
  },
  key(index) { try { return storage()?.key(index) ?? null } catch { return null } },
  get length() { try { return storage()?.length ?? 0 } catch { return 0 } },
}
