'use client'

import { useEffect, useLayoutEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { useConsent } from './consent-provider'
import { consentFromCookie } from '@/lib/cookie-consent'
import { replayPath } from '@/lib/session-replay'
import type { ReplayController } from '@/lib/session-replay-runtime'

/** Tiny gate stays in the app shell. The recorder is a separate lazy chunk,
 * fetched only AFTER consent, a safe route and the database switch allow it.
 */
export function SessionReplayRecorder() {
  const { ready, consent } = useConsent()
  const pathname = usePathname()
  const controller = useRef<ReplayController | null>(null)
  const currentPath = useRef(pathname)
  currentPath.current = pathname
  const eligible = Boolean(ready && consent?.analytics && replayPath(pathname))

  useEffect(() => {
    if (!eligible) return
    let cancelled = false
    async function start() {
      try {
        const response = await fetch('/api/track/replay/config', { cache: 'no-store' })
        if (!response.ok || !(await response.json()).enabled || cancelled ||
          !consentFromCookie(document.cookie)?.analytics) return
        const { createReplayController } = await import('@/lib/session-replay-runtime')
        if (cancelled) return
        const next = createReplayController()
        controller.current = next
        await next.navigate(currentPath.current || '')
      } catch { /* Optional telemetry can never break navigation. */ }
    }
    void start()
    return () => { cancelled = true; controller.current?.destroy(); controller.current = null }
    // Switching between eligible public pages keeps one session and upload queue.
  }, [eligible])

  useLayoutEffect(() => { void controller.current?.navigate(pathname || '') }, [pathname])
  return null
}
