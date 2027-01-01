'use client'

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { persistAccountConsent, prepareBrowserConsent } from '@/lib/account-preference-storage'
import { useAccountPreferences } from '@/components/auth/account-preferences-provider'
import {
  CONSENT_CHANGED, CONSENT_COOKIE, CONSENT_MAX_AGE, CONSENT_STORAGE_KEY, CONSENT_VERSION,
  LEGACY_CONSENT_KEY, NO_OPTIONAL_CONSENT, consentFromCookie, hasReducedConsent,
  type ConsentChoices, type CookieConsent,
} from '@/lib/cookie-consent'

type ConsentContextValue = {
  consent: CookieConsent | null
  ready: boolean
  save: (choices: ConsentChoices) => Promise<void>
}
const ConsentContext = createContext<ConsentContextValue>({
  consent: null, ready: false, save: async () => {},
})
export const useConsent = () => useContext(ConsentContext)

/** Remove accessible, known optional identifiers; never clear login/cart data.
 * Third-party / HttpOnly cookies cannot be deleted by this origin.
 */
export function clearOptionalIdentifiers() {
  const optional = /^(?:_ga(?:_|$)|_gid$|_gat|_gcl_|_fbp$|_fbc$|_clck$|_clsk$|_ttp$|ttcsid|umami|fpjs|ds_pv_sid$)/i
  for (const storage of ['localStorage', 'sessionStorage'] as const) {
    try {
      const store = window[storage]
      for (let i = store.length - 1; i >= 0; i--) {
        const key = store.key(i)
        if (key && optional.test(key)) store.removeItem(key)
      }
    } catch { /* Storage restrictions must fail closed, not break the site. */ }
  }
  const host = location.hostname.split('.')
  const domains = ['', ...host.map((_, i) => host.slice(i).join('.')).flatMap(value => [value, `.${value}`])]
  const parts = location.pathname.split('/')
  const paths = new Set(['/', ...parts.map((_, i) => parts.slice(0, i + 1).join('/') || '/')])
  for (const entry of document.cookie.split(';')) {
    const key = entry.trim().split('=')[0]
    if (!optional.test(key)) continue
    for (const domain of domains) for (const path of paths) {
      document.cookie = `${key}=; Max-Age=0; Path=${path};${domain ? ` Domain=${domain};` : ''} SameSite=Lax`
    }
  }
}

function mirrorChoice(consent: CookieConsent | null) {
  try {
    if (consent) {
      localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(consent))
      // Compatibility with notification PRs #552/#554. Reject is also settled.
      localStorage.setItem(LEGACY_CONSENT_KEY,
        consent.analytics || consent.marketing || consent.device ? 'accepted' : 'dismissed')
    } else {
      localStorage.removeItem(CONSENT_STORAGE_KEY)
      localStorage.removeItem(LEGACY_CONSENT_KEY)
    }
  } catch { /* In-memory consent still works when storage is unavailable. */ }
}

export function ConsentProvider({ children }: { children: ReactNode }) {
  const { ready: preferencesReady, accountId } = useAccountPreferences()
  const [consent, setConsent] = useState<CookieConsent | null>(null)
  const [ready, setReady] = useState(false)
  const [syncedFor, setSyncedFor] = useState<string | null | undefined>(undefined)
  const current = useRef<CookieConsent | null>(null)

  useLayoutEffect(() => {
    if (!preferencesReady) {
      current.current = null
      setReady(false)
      return
    }
    prepareBrowserConsent()
    const sync = () => {
      const next = consentFromCookie(document.cookie)
      const reduced = hasReducedConsent(current.current || NO_OPTIONAL_CONSENT, next || NO_OPTIONAL_CONSENT)
      current.current = next
      // Do not emit another storage write while handling another tab's write.
      setConsent(next)
      setReady(true)
      setSyncedFor(accountId)
      if (next) window.dispatchEvent(new Event('ds:cookies-settled'))
      if (!next || reduced) clearOptionalIdentifiers()
      if (reduced) location.reload() // unload third-party timers/listeners, not just script elements
    }
    const initial = consentFromCookie(document.cookie)
    mirrorChoice(initial)
    sync()
    const onStorage = (event: StorageEvent) => {
      if (event.key === CONSENT_STORAGE_KEY || event.key === null) sync()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener(CONSENT_CHANGED, sync)
    window.addEventListener('pageshow', sync)
    window.addEventListener('focus', sync)
    // Also stop trackers when consent expires while a tab stays open.
    const timer = window.setInterval(sync, 30_000)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener(CONSENT_CHANGED, sync)
      window.removeEventListener('pageshow', sync)
      window.removeEventListener('focus', sync)
      window.clearInterval(timer)
    }
  }, [preferencesReady, accountId])

  useEffect(() => {
    if (!preferencesReady || syncedFor !== accountId || !consent) return
    const remaining = consent.updatedAt + CONSENT_MAX_AGE * 1000 - Date.now()
    // Browsers clamp timeouts above 2^31-1 ms; revisit long-lived choices safely.
    const timer = window.setTimeout(() => {
      if (Date.now() < consent.updatedAt + CONSENT_MAX_AGE * 1000) return
      current.current = null
      setConsent(null)
      mirrorChoice(null)
      clearOptionalIdentifiers()
      if (consent.analytics || consent.marketing || consent.device) location.reload()
    }, Math.min(Math.max(remaining, 0), 2_147_000_000))
    return () => window.clearTimeout(timer)
  }, [consent, preferencesReady, syncedFor, accountId])

  const save = async (choices: ConsentChoices) => {
    if (!preferencesReady || syncedFor !== accountId) return
    const next: CookieConsent = { ...choices, version: CONSENT_VERSION, updatedAt: Date.now() }
    const reduced = hasReducedConsent(current.current || NO_OPTIONAL_CONSENT, next)
    document.cookie = `${CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify(next))}; Path=/; Max-Age=${CONSENT_MAX_AGE}; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`
    mirrorChoice(next)
    current.current = next
    setConsent(next)
    if (!choices.analytics || reduced) clearOptionalIdentifiers()
    // Start a keepalive account write before a withdrawal unloads trackers.
    // Browser choice is immediate; the scoped copy survives an offline retry.
    const persisted = persistAccountConsent(next)
    window.dispatchEvent(new Event(CONSENT_CHANGED))
    window.dispatchEvent(new Event('ds:cookies-settled'))
    if (reduced) {
      await Promise.race([persisted, new Promise(resolve => window.setTimeout(resolve, 800))])
      location.reload()
    }
  }

  const settled = preferencesReady && syncedFor === accountId && ready
  return <ConsentContext.Provider value={{ consent: settled ? consent : null, ready: settled, save }}>{children}</ConsentContext.Provider>
}
