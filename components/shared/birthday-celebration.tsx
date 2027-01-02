'use client'

import { preferenceStorage } from '@/lib/account-preference-storage'
import { AccountPreferenceBoundary } from '@/components/auth/account-preferences-provider'
/**
 * CelebrationBanner (BirthdayCelebration)
 * ---------------------------------------------------------------
 * Signed-in-only seasonal & milestone banner mounted globally in
 * ClientShell. Triggers once per user per occasion per year:
 *   1. Birthday on DOB (highest priority)
 *   2. Christmas season (Dec 1–26) when admin `/api/festive` is active
 *   3. New Year season (Dec 31–Jan 7)
 *
 * Design system compliance:
 *   - Crisp white surface with the occasion's story artwork in a small arch
 *   - Zero gradients, zero drop-shadow blobs, zero Sparkles/Zap icons
 *   - Purple + white confetti only
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight, X } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { OccasionScene } from '@/components/celebrations/art'
import { fetchCurrentLegalState } from '@/lib/legal-current'
import { getLocalCalendarDate } from '@/lib/birthday'
import {
  getActiveCelebrationOccasion,
  getCelebrationBannerCopy,
  getCelebrationConfettiColors,
  getNewYearEdition,
  getSeasonalSeenKey,
  isCelebrationStoryRoute,
  type CelebrationBannerCopy,
} from '@/lib/celebrations'

interface MeResponse {
  user?: {
    id?: string
    firstName?: string
    dateOfBirth?: string | null
    needsProfileCompletion?: boolean
    legalAcceptedVersion?: string | null
  }
  celebrationLinks?: {
    birthday?: string | null
    christmas?: string | null
    newYear?: string | null
  }
}

interface FestiveResponse {
  enabled?: boolean
}

const BANNER_TTL_MS = 8000

export default function BirthdayCelebration() {
  return <AccountPreferenceBoundary><ReadyBirthdayCelebration /></AccountPreferenceBoundary>
}

function ReadyBirthdayCelebration() {
  const pathname = usePathname()
  const { user: authUser, isAuthenticated } = useAuth()
  // Also wait while "Stay signed in?" is on screen; it shows on the next page.
  const isStoryRoute =
    isCelebrationStoryRoute(pathname) || pathname === '/signin/stay'
  const [banner, setBanner] = useState<CelebrationBannerCopy | null>(null)
  const [visible, setVisible] = useState(false)
  const [hoverPaused, setHoverPaused] = useState(false)

  const confettiFiredRef = useRef(false)
  const remainingMsRef = useRef(BANNER_TTL_MS)
  const lastTickRef = useRef(0)

  const checkAndTrigger = useCallback(async () => {
    if (isStoryRoute || !isAuthenticated || !authUser?.id) return
    if (authUser.needsProfileCompletion) return
    try {
      const [meRes, festiveRes, legalState] = await Promise.all([
        fetch('/api/auth/me', {
          credentials: 'include',
          cache: 'no-store',
        }),
        fetch('/api/festive', {
          cache: 'no-store',
        }).catch(() => null),
        fetchCurrentLegalState(),
      ])

      if (!meRes.ok) return
      const data = (await meRes.json()) as MeResponse

      const userId = data.user?.id
      const dob = data.user?.dateOfBirth ?? null
      const name = data.user?.firstName?.trim()
      if (!name) return
      if (data.user?.needsProfileCompletion) return
      if (
        data.user?.legalAcceptedVersion !== undefined &&
        data.user.legalAcceptedVersion !== legalState.acceptanceVersion
      ) {
        return
      }

      let festiveEnabled = true
      if (festiveRes && festiveRes.ok) {
        try {
          const festiveData = (await festiveRes.json()) as FestiveResponse
          festiveEnabled = festiveData.enabled !== false
        } catch {
          festiveEnabled = true
        }
      }

      const now = new Date()
      const occasion = getActiveCelebrationOccasion({
        dobIso: dob,
        festiveEnabled,
        now,
      })
      if (!occasion) return

      const signedHref =
        occasion === 'birthday'
          ? data.celebrationLinks?.birthday
          : occasion === 'christmas'
            ? data.celebrationLinks?.christmas
            : data.celebrationLinks?.newYear

      // Fail closed: a story is only offered when the server issued a
      // matching signed URL for this user & occasion. Members with no visits
      // yet never get one, but their birthday is still worth a greeting.
      if (!signedHref && occasion !== 'birthday') return

      const cal = getLocalCalendarDate(now)
      const celebrationYear =
        occasion === 'new-year'
          ? getNewYearEdition(cal).targetYear
          : cal.year
      const seenKey = getSeasonalSeenKey(occasion, userId, celebrationYear)

      if (typeof window !== 'undefined') {
        try {
          if (preferenceStorage.getItem(seenKey) === '1') return
          preferenceStorage.setItem(seenKey, '1')
        } catch {
          // Storage blocked — continue showing once this mount
        }
      }

      const copy = getCelebrationBannerCopy({
        occasion,
        firstName: name,
        now,
        hasRecap: Boolean(signedHref),
      })
      if (signedHref) copy.primaryCtaHref = signedHref

      remainingMsRef.current = BANNER_TTL_MS
      setBanner(copy)
      setVisible(true)

      if (!confettiFiredRef.current && typeof window !== 'undefined') {
        confettiFiredRef.current = true
        try {
          const mod = await import('canvas-confetti')
          const confetti = mod.default
          const colors = [...getCelebrationConfettiColors(occasion)]

          confetti({
            particleCount: 28,
            spread: 48,
            scalar: 0.75,
            startVelocity: 20,
            origin: { x: 0.85, y: 0.14 },
            colors,
            // Falls behind the card, never across its words.
            zIndex: 59,
            disableForReducedMotion: true,
          })
        } catch {
          /* non-essential */
        }
      }
    } catch {
      /* Auth or network failure must never disturb page rendering */
    }
  }, [isStoryRoute, isAuthenticated, authUser?.id, authUser?.needsProfileCompletion])

  useEffect(() => {
    if (isStoryRoute || !isAuthenticated) {
      setVisible(false)
      return
    }
    void checkAndTrigger()

    const onUserUpdated = () => {
      void checkAndTrigger()
    }
    window.addEventListener('user-updated', onUserUpdated)
    return () => {
      window.removeEventListener('user-updated', onUserUpdated)
    }
  }, [checkAndTrigger, isStoryRoute, isAuthenticated])

  useEffect(() => {
    if (!visible || hoverPaused) return
    lastTickRef.current = Date.now()

    const timer = window.setTimeout(() => {
      setVisible(false)
    }, Math.max(250, remainingMsRef.current))

    return () => {
      window.clearTimeout(timer)
      const elapsed = Date.now() - lastTickRef.current
      remainingMsRef.current = Math.max(0, remainingMsRef.current - elapsed)
    }
  }, [visible, hoverPaused])

  if (isStoryRoute || !visible || !banner) return null

  return (
    <div
      data-replay-block=""
      role="status"
      aria-live="polite"
      className="fixed top-3 right-3 left-3 sm:left-auto z-[60] flex justify-center sm:justify-end pointer-events-none"
    >
      <div
        onMouseEnter={() => setHoverPaused(true)}
        onMouseLeave={() => setHoverPaused(false)}
        onFocusCapture={() => setHoverPaused(true)}
        onBlurCapture={() => setHoverPaused(false)}
        className="pointer-events-auto relative w-full max-w-[328px] sm:w-[344px] overflow-hidden rounded-2xl border border-[#7B2D8E]/30 bg-white animate-in fade-in slide-in-from-top-2 duration-200"
      >
        <div className="flex items-stretch">
          <div
            className="relative my-2 ml-2 w-[78px] flex-shrink-0 overflow-hidden rounded-b-lg rounded-t-[39px] border-2 border-[#7B2D8E] bg-[#3E104B]"
            aria-hidden="true"
          >
            <OccasionScene occasion={banner.occasion} className="absolute inset-0 h-full w-full" />
          </div>

          <div className="flex min-w-0 flex-1 items-start gap-2 px-3 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-serif text-balance text-[17px] font-bold leading-tight text-[#5A1D6A] lining-nums pr-5 [overflow-wrap:anywhere] line-clamp-2">
                {banner.title}
              </p>
              <p className="mt-1 text-[11.5px] leading-snug text-balance text-gray-600 line-clamp-2">
                {banner.subtitle}
              </p>
              <div className="mt-2 flex items-center gap-2.5">
                <Link
                  href={banner.primaryCtaHref}
                  onClick={() => setVisible(false)}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-[#7B2D8E] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#5A1D6A] active:scale-[0.98]"
                >
                  {banner.primaryCtaLabel}
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
                <Link
                  href={banner.secondaryCtaHref}
                  onClick={() => setVisible(false)}
                  className="whitespace-nowrap text-[11px] font-medium text-gray-600 transition-colors hover:text-[#7B2D8E]"
                >
                  {banner.secondaryCtaLabel}
                </Link>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setVisible(false)}
              aria-label={banner.dismissAriaLabel}
              className="absolute right-2 top-2 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
