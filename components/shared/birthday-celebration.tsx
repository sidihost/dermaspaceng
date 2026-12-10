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
import { CURRENT_LEGAL_VERSION } from '@/lib/legal'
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

const BANNER_TTL_MS = 12000

export default function BirthdayCelebration() {
  const pathname = usePathname()
  const { user: authUser, isAuthenticated } = useAuth()
  const isStoryRoute = isCelebrationStoryRoute(pathname)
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
      const [meRes, festiveRes] = await Promise.all([
        fetch('/api/auth/me', {
          credentials: 'include',
          cache: 'no-store',
        }),
        fetch('/api/festive', {
          cache: 'no-store',
        }).catch(() => null),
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
        data.user.legalAcceptedVersion !== CURRENT_LEGAL_VERSION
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

      // Fail closed: only surface the banner when the server issued a
      // matching signed celebration URL for this user & occasion.
      if (!signedHref) return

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
      })
      copy.primaryCtaHref = signedHref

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
            particleCount: 70,
            spread: 68,
            origin: { x: 0.15, y: 0.6 },
            colors,
          })
          window.setTimeout(() => {
            confetti({
              particleCount: 70,
              spread: 68,
              origin: { x: 0.85, y: 0.6 },
              colors,
            })
          }, 240)
          window.setTimeout(() => {
            confetti({
              particleCount: 45,
              angle: 270,
              spread: 110,
              startVelocity: 24,
              gravity: 0.6,
              origin: { x: 0.5, y: 0 },
              colors,
            })
          }, 480)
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

  const isChristmas = banner.occasion === 'christmas'

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-0 z-[60] flex justify-center px-3 pt-3 pointer-events-none"
    >
      <div
        onMouseEnter={() => setHoverPaused(true)}
        onMouseLeave={() => setHoverPaused(false)}
        onFocusCapture={() => setHoverPaused(true)}
        onBlurCapture={() => setHoverPaused(false)}
        className={`pointer-events-auto relative w-full max-w-2xl overflow-hidden rounded-2xl border animate-in fade-in slide-in-from-top-4 duration-300 ${
          isChristmas
            ? 'border-[#5A1D6A] bg-[#7B2D8E] text-white'
            : 'border-[#7B2D8E]/20 bg-white'
        }`}
      >
        {isChristmas && (
          <svg
            aria-hidden="true"
            viewBox="0 0 220 130"
            fill="none"
            className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-95 hidden sm:block select-none"
          >
            <path
              d="M54 130 V66 C54 28 94 8 134 8 C174 8 214 28 214 66 V130"
              fill="#5A1D6A"
              fillOpacity="0.45"
              stroke="#E9D5FF"
              strokeOpacity="0.32"
              strokeWidth="1.1"
            />
            <line x1="96" y1="0" x2="96" y2="30" stroke="#E9D5FF" strokeOpacity="0.75" strokeWidth="1" />
            <rect x="92.5" y="29" width="7" height="3" rx="1" fill="#F5ECF8" />
            <circle cx="96" cy="44" r="12" fill="#3E104B" stroke="#E9D5FF" strokeWidth="1.1" />
            <g stroke="#FFFFFF" strokeWidth="1" strokeLinecap="round">
              <line x1="96" y1="37.5" x2="96" y2="50.5" />
              <line x1="90.4" y1="40.8" x2="101.6" y2="47.2" />
              <line x1="101.6" y1="40.8" x2="90.4" y2="47.2" />
            </g>
            <path d="M150 54 L172 114 H128 Z" fill="#3E104B" stroke="#D8B4FE" strokeOpacity="0.6" strokeWidth="1" />
            <path d="M150 40 L166 84 H134 Z" fill="#5A1D6A" stroke="#E9D5FF" strokeOpacity="0.7" strokeWidth="1" />
            <path d="M150 28 L161 56 H139 Z" fill="#9B4DB0" stroke="#F5ECF8" strokeOpacity="0.8" strokeWidth="1" />
            <circle cx="150" cy="24" r="2.4" fill="#FFFFFF" />
            <rect x="112" y="88" width="28" height="26" rx="2" fill="#FFFFFF" />
            <rect x="123.5" y="85" width="5" height="29" fill="#7B2D8E" />
            <rect x="112" y="99" width="28" height="4.5" fill="#7B2D8E" />
            <rect x="110" y="84" width="32" height="4.5" rx="1.5" fill="#F5ECF8" />
          </svg>
        )}

        <div className="relative flex items-stretch">
          {!isChristmas && (
            <div className="w-1.5 flex-shrink-0 bg-[#7B2D8E]" aria-hidden="true" />
          )}

          <div className="flex flex-1 items-start gap-3.5 p-4 sm:items-center sm:p-5">
            <div
              className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl ${
                isChristmas
                  ? 'bg-[#5A1D6A] border border-white/25 text-[#F5ECF8]'
                  : 'rounded-full bg-[#7B2D8E]/10 text-[#7B2D8E]'
              }`}
            >
              {banner.occasion === 'christmas' ? (
                <Snowflake className="h-5 w-5" aria-hidden="true" />
              ) : banner.occasion === 'new-year' ? (
                <Clock className="h-5 w-5" aria-hidden="true" />
              ) : (
                <Cake className="h-5 w-5" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              {isChristmas && (
                <p className="mb-1 inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-[#5A1D6A] px-2.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.18em] text-[#E9D5FF]">
                  Christmas at Dermaspace
                </p>
              )}
              <p
                className={`truncate font-serif text-base font-bold sm:text-lg ${
                  isChristmas ? 'text-white' : 'text-gray-900'
                }`}
              >
                {banner.title}
              </p>
              <p
                className={`mt-0.5 text-xs leading-relaxed sm:text-sm ${
                  isChristmas ? 'text-white/85' : 'text-gray-600'
                }`}
              >
                {banner.subtitle}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2.5">
                <Link
                  href={banner.primaryCtaHref}
                  onClick={() => setVisible(false)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors active:scale-[0.98] ${
                    isChristmas
                      ? 'bg-white text-[#7B2D8E] hover:bg-[#F5ECF8]'
                      : 'bg-[#7B2D8E] text-white hover:bg-[#5A1D6A]'
                  }`}
                >
                  {banner.primaryCtaLabel}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <Link
                  href={banner.secondaryCtaHref}
                  onClick={() => setVisible(false)}
                  className={`inline-flex items-center rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    isChristmas
                      ? 'border-white/30 bg-[#5A1D6A] text-white hover:bg-white hover:text-[#7B2D8E]'
                      : 'border-gray-200 text-gray-700 hover:border-[#7B2D8E]/30 hover:text-[#7B2D8E]'
                  }`}
                >
                  {banner.secondaryCtaLabel}
                </Link>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setVisible(false)}
              aria-label={banner.dismissAriaLabel}
              className={`flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full transition-colors ${
                isChristmas
                  ? 'border border-white/20 bg-[#5A1D6A] text-white/80 hover:bg-white hover:text-[#7B2D8E]'
                  : 'text-gray-400 hover:bg-gray-100 hover:text-gray-700'
              }`}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
