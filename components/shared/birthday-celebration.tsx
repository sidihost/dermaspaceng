'use client'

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
 *   - Crisp white surface with #7B2D8E rail & hairline border
 *   - Zero gradients, zero drop-shadow blobs, zero Sparkles/Zap icons
 *   - Purple + white confetti only
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight, Cake, Clock, Snowflake, X } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { HangingBauble } from '@/components/shared/christmas-ornaments'
import { CrystalLattice, DecoScaleLattice, PearlBurst } from '@/components/shared/festive-patterns'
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
          if (window.localStorage.getItem(seenKey) === '1') return
          window.localStorage.setItem(seenKey, '1')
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
      role="status"
      aria-live="polite"
      className="fixed top-3 right-3 left-3 sm:left-auto z-[60] flex justify-center sm:justify-end pointer-events-none"
    >
      <div
        onMouseEnter={() => setHoverPaused(true)}
        onMouseLeave={() => setHoverPaused(false)}
        onFocusCapture={() => setHoverPaused(true)}
        onBlurCapture={() => setHoverPaused(false)}
        className="pointer-events-auto relative w-full max-w-[328px] sm:w-[344px] overflow-hidden rounded-xl border border-[#7B2D8E]/25 bg-white animate-in fade-in slide-in-from-top-2 duration-200"
      >
        <div className="flex items-stretch">
          {banner.occasion === 'christmas' ? (
            // Christmas: a narrow brand-purple panel with a hanging
            // ornament, echoing the hero slide. Same compact height.
            <div
              className="relative w-11 flex-shrink-0 overflow-hidden bg-[#7B2D8E]"
              aria-hidden="true"
            >
              <CrystalLattice lineOpacity={0.14} crystalOpacity={0.38} />
              <HangingBauble className="absolute left-1/2 top-0 h-auto w-7 -translate-x-1/2" />
              <Snowflake className="absolute bottom-2 left-1/2 h-3 w-3 -translate-x-1/2 text-[#E9D5FF]" />
            </div>
          ) : banner.occasion === 'new-year' ? (
            // New Year: the same narrow purple panel with a deco scale
            // pattern, pearl-ring fireworks and the clock.
            <div
              className="relative w-11 flex-shrink-0 overflow-hidden bg-[#7B2D8E]"
              aria-hidden="true"
            >
              <DecoScaleLattice opacity={0.2} />
              <PearlBurst className="absolute left-1/2 top-1.5 h-9 w-9 -translate-x-1/2" />
              <Clock className="absolute bottom-2 left-1/2 h-3.5 w-3.5 -translate-x-1/2 text-[#E9D5FF]" />
            </div>
          ) : (
            <div className="w-1 flex-shrink-0 bg-[#7B2D8E]" aria-hidden="true" />
          )}

          <div className="flex flex-1 items-start gap-2.5 px-3 py-2.5">
            {banner.occasion === 'birthday' && (
              <div className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-[#7B2D8E]/10">
                <Cake className="h-3.5 w-3.5 text-[#7B2D8E]" aria-hidden="true" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-semibold text-gray-900 leading-tight">
                {banner.title}
              </p>
              <p className="mt-0.5 text-[11.5px] leading-snug text-gray-500 line-clamp-2">
                {banner.subtitle}
              </p>
              <div className="mt-1.5 flex items-center gap-2.5">
                <Link
                  href={banner.primaryCtaHref}
                  onClick={() => setVisible(false)}
                  className="inline-flex items-center gap-1 rounded-full bg-[#7B2D8E] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#5A1D6A] active:scale-[0.98]"
                >
                  {banner.primaryCtaLabel}
                  <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </Link>
                <Link
                  href={banner.secondaryCtaHref}
                  onClick={() => setVisible(false)}
                  className="text-[11px] font-medium text-gray-500 transition-colors hover:text-[#7B2D8E]"
                >
                  {banner.secondaryCtaLabel}
                </Link>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setVisible(false)}
              aria-label={banner.dismissAriaLabel}
              className="-mr-1 -mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
