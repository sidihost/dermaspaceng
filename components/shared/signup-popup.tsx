'use client'

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { X } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { useFeatureFlags } from '@/lib/use-feature-flag'
import { DISMISS_COOLDOWN_MS, parseStoredTimestamp } from '@/lib/newsletter-popup'
import { isSignupPopupSuppressedPath, SIGNUP_STORAGE_KEYS, shouldShowSignupPopup, signupScrollProgress } from '@/lib/signup-popup'
import { useConsent } from './consent-provider'
import { BrandButterfly } from './brand-butterfly'

function read(key: string, session = false): string | null {
  try { return (session ? sessionStorage : localStorage).getItem(key) } catch { return null }
}

function write(key: string, value: string, session = false) {
  try { (session ? sessionStorage : localStorage).setItem(key, value) } catch { /* In-memory refs still prevent repeat prompts. */ }
}

/** A quiet, non-modal invitation. Never locks scrolling or takes keyboard focus. */
export function SignupPopup() {
  const pathname = usePathname()
  const { user, isAuthenticated, isLoading } = useAuth()
  // Unlike ordinary UI flags, an invitation must fail closed while loading or
  // unavailable: its destination may be disabled.
  const flags = useFeatureFlags()
  const signupsEnabled = flags.signups === true
  const { consent, ready } = useConsent()
  const [open, setOpen] = useState(false)
  const startedAt = useRef<number | null>(null)
  const shown = useRef(false)
  const card = useRef<HTMLElement>(null)
  const previousFocus = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const now = Date.now()
    const stored = parseStoredTimestamp(read(SIGNUP_STORAGE_KEYS.startedAt, true))
    startedAt.current = stored !== null && stored <= now ? stored : now
    write(SIGNUP_STORAGE_KEYS.startedAt, String(startedAt.current), true)
  }, [])

  useEffect(() => {
    // Re-evaluate while open too: signing in, opening cookie settings, or starting
    // a booking hides the invitation immediately without recording a dismissal.
    const evaluate = () => {
      const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"], dialog[open]'))
      const anotherDialog = dialogs.some(element => element !== card.current && element.getClientRects().length > 0)
      const active = document.activeElement
      const editing = active instanceof HTMLElement && !card.current?.contains(active) &&
        active.matches('input, textarea, select, [contenteditable="true"]')
      const interrupted = anotherDialog || editing
      const dismissedAt = parseStoredTimestamp(read(SIGNUP_STORAGE_KEYS.dismissedAt))
      const allowed = signupsEnabled && !isLoading && !isAuthenticated && !user &&
        ready && !!consent && !isSignupPopupSuppressedPath(pathname) &&
        document.visibilityState === 'visible' && !interrupted &&
        (dismissedAt === null || Date.now() - dismissedAt >= DISMISS_COOLDOWN_MS)
      if (!allowed) {
        setOpen(false)
        return
      }
      if (shown.current) return
      const now = Date.now()
      if (!shouldShowSignupPopup({
        pathname, enabled: signupsEnabled, authLoading: isLoading,
        signedIn: isAuthenticated || !!user, cookiesSettled: ready && !!consent,
        pageVisible: document.visibilityState === 'visible', interrupted,
        elapsedMs: now - (startedAt.current ?? now),
        scrollProgress: signupScrollProgress(window.scrollY, document.documentElement.scrollHeight, window.innerHeight),
        shownInSession: read(SIGNUP_STORAGE_KEYS.sessionShown, true) === '1',
        dismissedAt,
        lastShownAt: parseStoredTimestamp(read(SIGNUP_STORAGE_KEYS.lastShownAt)),
        now,
      })) return
      shown.current = true
      previousFocus.current = document.activeElement as HTMLElement
      write(SIGNUP_STORAGE_KEYS.sessionShown, '1', true)
      write(SIGNUP_STORAGE_KEYS.lastShownAt, String(now))
      setOpen(true)
    }
    evaluate()
    const interval = window.setInterval(evaluate, 1000)
    const observer = new MutationObserver(evaluate)
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'data-state', 'hidden'] })
    window.addEventListener('scroll', evaluate, { passive: true })
    window.addEventListener('resize', evaluate)
    window.addEventListener('storage', evaluate)
    document.addEventListener('visibilitychange', evaluate)
    document.addEventListener('focusin', evaluate)
    return () => {
      clearInterval(interval)
      observer.disconnect()
      window.removeEventListener('scroll', evaluate)
      window.removeEventListener('resize', evaluate)
      window.removeEventListener('storage', evaluate)
      document.removeEventListener('visibilitychange', evaluate)
      document.removeEventListener('focusin', evaluate)
    }
  }, [pathname, signupsEnabled, isLoading, isAuthenticated, user, ready, consent])

  function dismiss() {
    write(SIGNUP_STORAGE_KEYS.dismissedAt, String(Date.now()))
    if (card.current?.contains(document.activeElement)) previousFocus.current?.focus()
    setOpen(false)
  }

  if (!open) return null
  const redirect = `${pathname || '/'}${typeof window === 'undefined' ? '' : window.location.search}`

  return (
    <aside ref={card} role="dialog" aria-modal="false" aria-live="polite" aria-labelledby="signup-invitation-heading"
      aria-describedby="signup-invitation-description"
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); dismiss() } }}
      className="fixed inset-x-3 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-[75] max-h-[calc(100dvh-8rem)] overflow-y-auto rounded-[2rem] bg-derma-600 p-6 text-white sm:inset-x-auto sm:left-6 sm:w-[390px] sm:p-7 md:bottom-6 md:max-h-[80dvh]">
      <button type="button" aria-label="Close sign-up invitation" onClick={dismiss}
        className="absolute right-3 top-3 flex size-11 items-center justify-center rounded-full text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        <X className="size-5" aria-hidden="true" />
      </button>
      <BrandButterfly className="mb-4 size-9 text-derma-100" />
      <h2 id="signup-invitation-heading" className="max-w-[260px] font-serif text-[28px] font-medium leading-tight">Make space for<br />your skin.</h2>
      <p id="signup-invitation-description" className="mt-3 text-sm leading-relaxed text-derma-50">
        Create your Dermaspace account for treatment picks tailored to you and all your bookings in one place.
      </p>
      <Link href={`/signup?redirect=${encodeURIComponent(redirect)}`} onClick={() => setOpen(false)}
        className="mt-5 flex min-h-12 items-center justify-center rounded-full bg-white px-5 text-sm font-semibold text-derma-800 hover:bg-derma-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        Create my account
      </Link>
      <button type="button" onClick={dismiss}
        className="mt-2 min-h-11 w-full rounded-full text-sm font-medium text-white underline underline-offset-4 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
        Keep exploring
      </button>
    </aside>
  )
}
