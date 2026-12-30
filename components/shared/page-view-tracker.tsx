'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { useConsent } from './consent-provider'

/**
 * <PageViewTracker />
 *
 * Logs consented client-side route changes to /api/track/pageview.
 */
export function PageViewTracker() {
  const { consent } = useConsent()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const lastLoggedRef = useRef<string>('')

  useEffect(() => {
    if (!consent?.analytics) {
      lastLoggedRef.current = ''
      return
    }
    if (!pathname) return

    const skip =
      pathname.startsWith('/admin') ||
      pathname.startsWith('/staff') ||
      pathname.startsWith('/api') ||
      pathname.startsWith('/_next')
    if (skip) return

    const params = new URLSearchParams(searchParams?.toString() ?? '')
    for (const sensitive of ['token', 'reset', 'invite', 'code', 'access_token']) {
      params.delete(sensitive)
    }
    const qs = params.toString()
    const fullPath = qs ? `${pathname}?${qs}` : pathname

    if (lastLoggedRef.current === fullPath) return
    lastLoggedRef.current = fullPath

    let sessionId = ''
    try {
      sessionId = sessionStorage.getItem('ds_pv_sid') || ''
      if (!sessionId) {
        sessionId =
          (crypto as Crypto & { randomUUID?: () => string }).randomUUID?.() ||
          `s-${Date.now()}-${Math.random().toString(36).slice(2)}`
        sessionStorage.setItem('ds_pv_sid', sessionId)
      }
    } catch {
      /* ignore */
    }

    try {
      fetch('/api/track/pageview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: fullPath,
          title: typeof document !== 'undefined' ? document.title : '',
          referrer: typeof document !== 'undefined' ? document.referrer : '',
          sessionId,
        }),
        keepalive: true,
      }).catch(() => {})
    } catch {
      /* ignore */
    }
  }, [pathname, searchParams, consent?.analytics])

  return null
}
