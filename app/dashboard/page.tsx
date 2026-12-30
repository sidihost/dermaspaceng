'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Header from '@/components/layout/header'
import Footer from '@/components/layout/footer'
import ActivityFeed from '@/components/dashboard/activity-feed'
import { SecurityReminder } from '@/components/dashboard/security-reminder'
// Personalised membership card. Renders the brand-purple panel for
// active subscribers (Silver / Gold / Platinum) and short-circuits to
// null otherwise — the dashboard's "Standard / Upgrade" stat tile
// already covers that case. Source of truth is /api/auth/me.
import { TellUsCard } from '@/components/recommendations/tell-us-card'
import { DashboardPicks } from '@/components/dashboard/for-you'
import { BrandButterfly } from '@/components/shared/brand-butterfly'
import { answeredCount, toCustomerPreferences, type CustomerPreferences } from '@/lib/customer-preferences'
import { MembershipCard, type MembershipBlock } from '@/components/dashboard/membership-card'


import { 
  User, Calendar, Heart, Settings, LogOut, Gift, Clock, 
  ChevronRight, Star, ArrowRight, MessageSquare, Wallet, Sliders, Ticket,
  Package, Flower2, Trash2, Receipt, Crown, Lightbulb, Cake, Snowflake
} from 'lucide-react'
import { getLocalCalendarDate } from '@/lib/birthday'
import { getNewYearEdition } from '@/lib/celebrations'
import useSWR from 'swr'
import { useFavorites, type Favorite } from '@/hooks/use-favorites'
import { AvatarPicker } from '@/components/profile/avatar-picker'
import PageLoader from '@/components/shared/page-loader'
import { UserAvatar } from '@/components/shared/user-avatar'
import { HangingBaubles } from '@/components/shared/christmas-ornaments'
import {
  CrystalLattice,
  DecoScaleLattice,
  PearlBurst,
  ScallopValance,
} from '@/components/shared/festive-patterns'
import {
  broadcastUserUpdated,
  clearCachedUser,
  readCachedUser,
  syncCachedUser,
  writeCachedUser,
} from '@/lib/auth-cache'
import { logoutAndRedirect } from '@/lib/logout'
import {
  formatAccountSubtitle,
  getVisibleEmail,
  shouldPromptEmailVerification,
  shouldRequireProfileCompletion,
} from '@/lib/auth-onboarding'

// Butterfly Logo
function ButterflyLogo({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" fill="currentColor">
      <path d="M16 4c-3.3 0-6 2.7-6 6 0 2 1 3.7 2.4 4.9-.8.4-1.7 1.1-2.4 1.7-2-1.6-4.7-2.6-7.3-2.6-.8 0-1.3.5-1.3 1.3s.5 1.3 1.3 1.3c1.9 0 3.6.7 5.1 1.7C6 20 5.3 22.3 5.3 24.7c0 .8.5 1.3 1.3 1.3s1.3-.5 1.3-1.3c0-1.9.5-3.6 1.5-5.1.7.4 1.5.8 2.3 1.1-.7 1.5-1.1 3.2-1.1 4.9 0 3.3 2.7 5.7 5.3 5.7s5.3-2.4 5.3-5.7c0-1.7-.4-3.5-1.1-4.9.8-.3 1.6-.7 2.3-1.1 1 1.5 1.5 3.2 1.5 5.1 0 .8.5 1.3 1.3 1.3s1.3-.5 1.3-1.3c0-2.4-.7-4.7-2.4-6.3 1.5-1 3.2-1.7 5.1-1.7.8 0 1.3-.5 1.3-1.3s-.5-1.3-1.3-1.3c-2.7 0-5.3 1.1-7.3 2.6-.7-.7-1.6-1.3-2.4-1.7C21 13.7 22 12 22 10c0-3.3-2.7-6-6-6zm0 2.7c1.9 0 3.3 1.5 3.3 3.3S17.9 13.3 16 13.3s-3.3-1.5-3.3-3.3S14.1 6.7 16 6.7z"/>
    </svg>
  )
}

export default function DashboardPage() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState('overview')
  
  // Handle tab query parameter from URL
  useEffect(() => {
    const tabParam = new URLSearchParams(window.location.search).get('tab')
    // Bookings / wallet / transactions are now their own routes —
    // anyone arriving with `?tab=bookings` (legacy mobile nav links,
    // saved bookmarks, push notifications) gets redirected to the
    // dedicated page instead of an inline tab that no longer exists.
    if (tabParam === 'appointments' || tabParam === 'bookings') {
      router.replace('/dashboard/bookings')
      return
    }
    if (tabParam === 'transactions') {
      router.replace('/dashboard/transactions')
      return
    }
    if (tabParam === 'preferences') {
      router.replace('/dashboard/preferences')
      return
    }
    if (tabParam && ['overview', 'favorites', 'rewards'].includes(tabParam)) {
      setActiveTab(tabParam)
    }
  }, [])
  const [isLoading, setIsLoading] = useState(true)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [user, setUser] = useState<{
    id: string
    firstName: string
    lastName: string
    email: string
    username?: string | null
    xUsername?: string | null
    emailIsPlaceholder?: boolean
    emailVerified?: boolean
    mustChangePassword?: boolean
    profileComplete?: boolean
    hasSocialAuth?: boolean
    needsProfileCompletion?: boolean
    avatarUrl?: string | null
    dateOfBirth?: string | null
    gender?: 'male' | 'female' | null
    /** Operator role — drives which avatar pool the picker shows
     *  ("staff" / "admin" -> curated team portraits, otherwise the
     *  customer pool). Comes straight from /api/auth/me's user
     *  payload; legacy customer rows simply have it undefined. */
    role?: 'user' | 'staff' | 'admin'
    /** Membership subscription block. `tier` is null for non-members.
     *  Drives the personalised <MembershipCard> + the "Member" stat
     *  tile label below. */
    membership?: MembershipBlock | null
  } | null>(null)
  const [showAIWelcome, setShowAIWelcome] = useState(false)
  // Avatar intro is shown once to every user (new and existing) so
  // they know they can now pick a curated 3D avatar. Gated by a
  // localStorage key — once dismissed, it never comes back. The
  // AvatarPicker itself is a separate overlay so the intro modal
  // doesn't have to render it inline.
  const [showAvatarIntro, setShowAvatarIntro] = useState(false)
  const [showAvatarPicker, setShowAvatarPicker] = useState(false)
  
  // Only known once /api/auth/me has answered, so the invitation below never
  // flashes for someone who already told us about their skin.
  const [savedAnswers, setSavedAnswers] = useState<CustomerPreferences | null>(null)
  // Favorites are backed by /api/user/favorites (Neon-persisted) and
  // kept in sync across the site via SWR — the same hook powers every
  // FavoriteButton on service / package / treatment cards, so toggles
  // from any page show up here without an extra refetch.
  const { favorites, isLoading: favoritesLoading, removeFavorite } = useFavorites()
  const [chatHistory, setChatHistory] = useState<Array<{ id: string; title: string; date: string }>>([])
  // Total unread admin replies across all support tickets (drives the
  // Support badge on the sidebar & the Quick Action card).
  const [supportUnread, setSupportUnread] = useState(0)
  const [celebrationLinks, setCelebrationLinks] = useState<{
    birthday?: string | null
    christmas?: string | null
    newYear?: string | null
  }>({})
  const showBirthdayCard = Boolean(celebrationLinks.birthday)
  const showChristmasCard = Boolean(celebrationLinks.christmas)
  const showNewYearCard = Boolean(celebrationLinks.newYear)
  const newYearEdition = getNewYearEdition(getLocalCalendarDate())

  useEffect(() => {
    const cached = readCachedUser()
    if (cached) {
      setUser((prev) =>
        prev ?? {
          id: cached.id,
          firstName: cached.firstName,
          lastName: cached.lastName,
          email: '',
          avatarUrl: cached.avatarUrl ?? null,
          username: cached.username ?? null,
          role: cached.role ?? undefined,
          gender: cached.gender ?? null,
        },
      )
      setIsLoading(false)
    }

    const checkAuth = async () => {
      try {
        const [res, ticketsRes, dermaSessionsRes] = await Promise.all([
          fetch('/api/auth/me', { credentials: 'include', cache: 'no-store' }),
          fetch('/api/tickets', { credentials: 'include', cache: 'no-store' }).catch(() => null),
          fetch('/api/derma/sessions', { credentials: 'include', cache: 'no-store' }).catch(() => null),
        ])
        if (res.status === 401) {
          clearCachedUser()
          router.replace('/signin?redirect=/dashboard')
          return
        }
        if (res.ok) {
          const data = await res.json()
          if (!data?.user) {
            clearCachedUser()
            router.replace('/signin?redirect=/dashboard')
            return
          }
          if (
            data.user.needsProfileCompletion ||
            shouldRequireProfileCompletion(data.user)
          ) {
            router.replace('/complete-profile')
            return
          }
          const changed =
            !cached ||
            cached.id !== data.user.id ||
            cached.avatarUrl !== data.user.avatarUrl ||
            cached.role !== data.user.role
          syncCachedUser(data.user)
          if (changed) {
            broadcastUserUpdated()
          }
          setUser(data.user)
          setCelebrationLinks(data.celebrationLinks ?? {})

          setSavedAnswers(toCustomerPreferences(data.preferences))

          if (!data.welcomeDismissed) {
            setShowAIWelcome(true)
          } else if (!data.avatarIntroDismissed) {
            setTimeout(() => setShowAvatarIntro(true), 600)
          }

          if (dermaSessionsRes && dermaSessionsRes.ok) {
            try {
              const dermaData = await dermaSessionsRes.json()
              const sessions = Array.isArray(dermaData?.sessions) ? dermaData.sessions : []
              setChatHistory(
                sessions.slice(0, 5).map((s: { id: string; title: string; createdAt?: string }) => ({
                  id: s.id,
                  title: s.title,
                  date: s.createdAt ? new Date(s.createdAt).toLocaleDateString() : '',
                })),
              )
            } catch {
              /* non-blocking */
            }
          }

          if (ticketsRes && ticketsRes.ok) {
            try {
              const ticketsData = await ticketsRes.json()
              const total = (ticketsData.tickets || []).reduce(
                (sum: number, t: { unread_reply_count?: number }) =>
                  sum + (t.unread_reply_count || 0),
                0,
              )
              setSupportUnread(total)
            } catch {
              /* non-blocking */
            }
          }
        }
      } catch (err) {
        console.error('[dashboard] auth check error:', err)
      } finally {
        setIsLoading(false)
      }
    }
    checkAuth()
  }, [router])

  const handleAIWelcomeYes = async () => {
    await dismissAIWelcome()
    // Open the AI chat by dispatching a custom event
    window.dispatchEvent(new CustomEvent('openDermaAI'))
  }

  const dismissAIWelcome = async () => {
    setShowAIWelcome(false)

    // Queue the avatar intro right after the AI welcome so new users
    // see: AI welcome -> avatar intro -> (optional) preferences.
    // Server-side `avatar_intro_dismissed` is the source of truth, so
    // we re-check it here too — if a user has already dismissed it on
    // another device we don't want to nag them again.
    try {
      const res = await fetch('/api/user/preferences')
      if (res.ok) {
        const data = await res.json()
        if (!data.avatarIntroDismissed) {
          setTimeout(() => setShowAvatarIntro(true), 250)
        }
      } else {
        // Fall back to showing it; the dismiss handler will persist.
        setTimeout(() => setShowAvatarIntro(true), 250)
      }
    } catch {
      setTimeout(() => setShowAvatarIntro(true), 250)
    }

    try {
      await fetch('/api/user/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ skipped: true })
      })
    } catch (error) {
      console.error('Failed to save skip status:', error)
    }
  }

  // Persist the "have seen the avatar intro" flag in the database so
  // we don't nag the same user on every visit, on any device. The
  // call is fire-and-forget — if it fails we still close the modal
  // locally; it'll re-prompt on the next visit which is acceptable
  // (worst case the user dismisses it twice).
  const markAvatarIntroSeen = () => {
    setShowAvatarIntro(false)
    fetch('/api/user/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ avatarIntroDismissed: true }),
    }).catch((err) => {
      console.error('Failed to persist avatar intro dismissal:', err)
    })
  }

  // "Pick my avatar" CTA in the intro modal — closes the intro and
  // immediately opens the AvatarPicker overlay so the user can
  // actually choose one.
  const handleAvatarIntroPick = () => {
    markAvatarIntroSeen()
    setShowAvatarPicker(true)
  }

  // Save the user's avatar pick. Gender is not sent here — the
  // settings page handles gender selection separately; this call
  // just persists the image URL through the shared profile PUT
  // endpoint. Uses echoed name/phone to keep the server validator
  // happy (same trick we use in settings).
  const saveAvatarFromDashboard = async (url: string | null) => {
    if (!user) return
    const previous = user.avatarUrl ?? null
    setUser((prev) => (prev ? { ...prev, avatarUrl: url } : prev))
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: user.firstName,
          lastName: user.lastName,
          avatarUrl: url,
        }),
      })
      if (!res.ok) throw new Error('save failed')
      const data = await res.json().catch(() => ({}))
      const savedUrl = data?.user?.avatarUrl ?? url
      const updatedUser = { ...user, avatarUrl: savedUrl }
      setUser(updatedUser)
      writeCachedUser(updatedUser)
      // Let the header (and any other listener) know the user's
      // avatar has changed so they can refresh without a page reload.
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('user-updated'))
      }
    } catch {
      // Roll back optimistic update on failure.
      setUser((prev) => (prev ? { ...prev, avatarUrl: previous } : prev))
    } finally {
      setShowAvatarPicker(false)
    }
  }

  const handleAIWelcomeNo = async () => {
    await dismissAIWelcome()
    // Next step of the welcome. The avatar intro waits for their return.
    router.push('/dashboard/preferences')
  }

  const handleLogout = async () => {
    setIsLoggingOut(true)
    // Shared helper: POSTs /api/auth/logout, wipes the localStorage
    // user cache, and hard-redirects so SWR / module caches drop.
    // Without the cache wipe the home page's first paint flashed
    // the just-logged-out user before /api/auth/me's 401 landed.
    await logoutAndRedirect('/')
  }

  if (isLoading) {
    return <PageLoader label="Loading..." />
  }

  if (isLoggingOut) {
    return <PageLoader label="Logging out..." />
  }

  return (
    <main className="min-h-screen bg-white">
      <Header />
      
      {/* AI Welcome Modal - First login */}
      {showAIWelcome && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={dismissAIWelcome} />
          <div className="relative w-full sm:max-w-sm bg-white rounded-t-2xl sm:rounded-2xl p-6 pb-24 sm:pb-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#7B2D8E] flex items-center justify-center mx-auto mb-4">
              <ButterflyLogo className="w-8 h-8 text-white" />
            </div>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">
              Welcome, {user?.firstName}!
            </h2>
            <p className="text-sm text-gray-500 mb-6">
              Would you like to chat with Derma AI, your personal skincare assistant? I can help you find the perfect treatments.
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleAIWelcomeNo}
                className="flex-1 py-3 text-sm font-medium text-gray-600 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors"
              >
                Not Now
              </button>
              <button
                onClick={handleAIWelcomeYes}
                className="flex-1 py-3 text-sm font-medium text-white bg-[#7B2D8E] rounded-xl hover:bg-[#6B2278] transition-colors"
              >
                Chat Now
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Avatar Intro Modal — shown once per user (new + existing)
          so they discover they can now pick a curated 3D character
          avatar. Uses the exact same shell dimensions (`sm:max-w-sm`
          + bottom-sheet on mobile) as the AI Welcome modal above so
          it feels like part of the same guided tour, not a bolt-on. */}
      {showAvatarIntro && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={markAvatarIntroSeen} />
          <div className="relative w-full sm:max-w-sm bg-white rounded-t-2xl sm:rounded-2xl p-6 pb-24 sm:pb-6 text-center">
            {/* Three-avatar preview stack — uses dedicated "tour" art
                that is intentionally NOT in the picker grid, so the
                modal feels like a teaser ("here's a vibe") rather
                than spoiling three real options. Sized at 64/80/64.
                Each avatar represents one of the three majority
                Nigerian groups (Yoruba gele, Igbo isiagu, Hausa
                hijab), women and a man, so users see themselves immediately. */}
            <div className="flex items-center justify-center mb-5">
              <div className="flex -space-x-3">
                <span className="w-16 h-16 rounded-full border-[3px] border-white overflow-hidden">
                  <img src="/avatars/tour-1.jpg" alt="" aria-hidden="true" className="w-full h-full object-cover" />
                </span>
                <span className="w-20 h-20 rounded-full border-[3px] border-[#E9D5FF] overflow-hidden relative z-[1]">
                  <img src="/avatars/tour-3.jpg" alt="" aria-hidden="true" className="w-full h-full object-cover" />
                </span>
                <span className="w-16 h-16 rounded-full border-[3px] border-white overflow-hidden">
                  <img src="/avatars/tour-2.jpg" alt="" aria-hidden="true" className="w-full h-full object-cover" />
                </span>
              </div>
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7B2D8E] mb-1.5">
              New
            </p>
            <h2 className="text-lg font-semibold text-gray-900 mb-2">
              Make it yours, {user?.firstName}
            </h2>
            <p className="text-sm text-gray-500 mb-6">
              You can now pick a beautiful avatar that matches your vibe. Your new look shows up on your profile everywhere.
            </p>
            <div className="flex gap-3">
              <button
                onClick={markAvatarIntroSeen}
                className="flex-1 py-3 text-sm font-medium text-gray-600 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors"
              >
                Maybe later
              </button>
              <button
                onClick={handleAvatarIntroPick}
                className="flex-1 py-3 text-sm font-medium text-white bg-[#7B2D8E] rounded-xl hover:bg-[#6B2278] transition-colors"
              >
                Pick avatar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Avatar Picker — rendered at the dashboard root so the intro
          modal CTA can open it directly. Gender comes from the user
          record so men and women see different pools. When the user
          has no gender yet (the common first-time-tour case) the
          picker shows its inline Men / Women chooser; `onGenderSelect`
          persists that choice against the same profile endpoint that
          stores avatar/name, which is why we echo first/last name.
          Without this prop the tour would appear to "do nothing"
          after tapping a card on the very first session — the grid
          would flip locally but the choice would vanish on reload. */}
      {user && (
              <AvatarPicker
                open={showAvatarPicker}
                onClose={() => setShowAvatarPicker(false)}
                currentUrl={user.avatarUrl ?? null}
                initials={`${user.firstName?.charAt(0) || ''}${user.lastName?.charAt(0) || ''}`.toUpperCase()}
                gender={user.gender ?? null}
                // Pass through the operator role so staff/admin
                // accounts who land on the customer dashboard (e.g.
                // a staff member testing a booking flow) see their
                // own curated team portraits instead of the
                // customer hoodie/snapback faces.
                role={user.role ?? 'user'}
                onSelect={saveAvatarFromDashboard}
          onGenderSelect={async (g) => {
            const res = await fetch('/api/auth/profile', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                firstName: user.firstName,
                lastName: user.lastName,
                gender: g,
              }),
            })
            if (!res.ok) throw new Error('gender save failed')
            const updatedUser = { ...user, gender: g }
            setUser(updatedUser)
            writeCachedUser(updatedUser)
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('user-updated'))
            }
          }}
        />
      )}

      {/* Dashboard outer rhythm — third pass after second user
          review. Total vertical real-estate above the fold is what
          matters here: every card was internally fine, but stacked
          together they pushed Quick Actions / Activity Feed below
          the fold on a Pixel 7. We've taken the page chrome down to
          the bone:
            - outer:           py-3 md:py-4 → py-2.5 md:py-3
            - welcome card:    p-3 md:p-4   → p-2.5 md:p-3
            - welcome margin:  mb-3         → mb-2.5
            - sidebar↔main gap-4 lg:gap-5   → gap-3 lg:gap-4
            - mobile book btn: mt-3 py-2.5  → mt-2.5 py-2
          On desktop nothing important changes (the layout is wide,
          not tall) but on mobile the user now sees stats AND quick
          actions in a single viewport. */}
      <div className="py-2.5 md:py-3 lg:py-6 px-3 md:px-4 lg:px-6 xl:px-8">
        <div className="max-w-7xl mx-auto">
          {/* Welcome Header — solid brand purple with the logo's butterfly
              behind it. Same content and row layout at every size. */}
          <div className="relative overflow-hidden rounded-3xl bg-derma-600 p-4 sm:p-6 lg:px-9 lg:py-10 mb-3 lg:mb-6">
            <BrandButterfly className="pointer-events-none absolute -right-5 -top-5 size-36 text-derma-700 sm:right-52 sm:-top-6 sm:size-44 lg:right-72 lg:-top-9 lg:size-60" />
            <div className="relative flex items-center justify-between gap-3 lg:gap-6">
              <div className="flex items-center gap-3.5 lg:gap-6 min-w-0">
                <button
                  type="button"
                  onClick={() => setShowAvatarPicker(true)}
                  className="size-14 lg:size-20 rounded-[1.6rem_0.9rem_0.9rem_0.9rem] lg:rounded-[2.25rem_1.25rem_1.25rem_1.25rem] bg-white flex items-center justify-center text-derma-600 font-semibold text-lg lg:text-2xl flex-shrink-0 overflow-hidden focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  aria-label="Change avatar"
                >
                  <UserAvatar
                    avatarUrl={user?.avatarUrl}
                    firstName={user?.firstName}
                    lastName={user?.lastName}
                    role={user?.role}
                    gender={user?.gender}
                    sizePx={112}
                    priority
                    alt={user?.firstName ? `${user.firstName}'s avatar` : ''}
                  />
                </button>
                <div className="min-w-0 leading-tight">
                  <h1 className="font-serif text-[1.7rem] max-[359px]:text-[1.4rem] sm:text-3xl lg:text-[2.75rem] font-medium leading-[1.15] tracking-[-0.01em] text-white truncate">
                    Welcome, {user?.firstName}!
                  </h1>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 lg:mt-1">
                    <p className="text-[13px] lg:text-[15px] text-derma-100 truncate">
                      {formatAccountSubtitle(user)}
                    </p>
                    {shouldPromptEmailVerification(user) && (
                      <Link
                        href={`/verify-email?email=${encodeURIComponent(getVisibleEmail(user))}&send=1`}
                        className="-my-3 py-3 text-[13px] font-semibold text-white underline underline-offset-4 decoration-derma-300 hover:decoration-white transition-colors shrink-0"
                      >
                        Verify your email
                      </Link>
                    )}
                  </div>
                </div>
              </div>
              <Link
                href="/booking"
                className="hidden sm:inline-flex min-h-12 items-center gap-2 px-5 lg:px-6 bg-white text-derma-700 text-sm lg:text-[15px] font-semibold rounded-2xl hover:bg-derma-100 transition-colors flex-shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white"
              >
                <Calendar className="w-4 h-4" />
                Book appointment
              </Link>
            </div>
            <Link
              href="/booking"
              className="relative sm:hidden mt-4 flex min-h-12 items-center justify-center gap-2 w-full bg-white text-derma-700 text-[15px] font-semibold rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <Calendar className="w-4 h-4" />
              Book Appointment
            </Link>
          </div>

          {/* Personalised membership panel. Renders the full brand-
              purple card with wallet balance + renewal state for
              active members; legacy/non-members see nothing here
              (the Member stat tile below handles their CTA). */}
          {user?.membership?.tier && user.membership.status === 'active' && (
            <div className="mb-3 lg:mb-6">
                <MembershipCard
                  membership={user.membership}
                  firstName={user.firstName}
                  lastName={user.lastName}
                  avatarUrl={user.avatarUrl ?? null}
                />
            </div>
          )}

          <div className="flex flex-col lg:flex-row gap-3 lg:gap-5 xl:gap-6">
            {/* Sidebar */}
            <div className="lg:w-60 xl:w-64 flex-shrink-0">
              <div className="bg-white rounded-3xl border border-derma-200/70 p-2 lg:p-2.5 lg:sticky lg:top-20">
                <div className="flex lg:flex-col gap-1 overflow-x-auto -mx-1 px-1 lg:mx-0 lg:px-0 scrollbar-hide">
                  {[
                    { id: 'overview', label: 'Overview', icon: User },
                    { id: 'ai', label: 'Derma AI', icon: null, isAI: true },
                    // Bookings + Wallet + Transactions are full-page
                    // history surfaces now (`/dashboard/bookings`,
                    // `/dashboard/wallet`, `/dashboard/transactions`).
                    // Booking flows live on the bottom mobile nav and
                    // on the homepage CTA, so we don't need an inline
                    // "Book" tab in the sidebar any more — it was
                    // duplicating navigation that already exists.
                    { id: 'bookings', label: 'My Bookings', icon: Clock, href: '/dashboard/bookings' },
                    { id: 'consultations', label: 'Consultations', icon: Calendar, href: '/dashboard/consultations' },
                    { id: 'wallet', label: 'Wallet', icon: Wallet, href: '/dashboard/wallet' },
                    { id: 'transactions', label: 'Transactions', icon: Receipt, href: '/dashboard/transactions' },
                    { id: 'favorites', label: 'Saved', icon: Heart, href: '/dashboard/saved' },
                    { id: 'preferences', label: 'Preferences', icon: Sliders, href: '/dashboard/preferences' },
                    { id: 'support', label: 'Support', icon: Ticket, href: '/dashboard/support' },
                    { id: 'ideas', label: 'Feature Requests', icon: Lightbulb, href: '/feature-requests' },
                    { id: 'settings', label: 'Settings', icon: Settings, href: '/dashboard/settings' },
                  ].map(item => (
                    item.href ? (
                      <Link
                        key={item.id}
                        href={item.href}
                        className="group flex min-h-11 items-center gap-2.5 px-3.5 rounded-2xl text-sm font-medium transition-colors whitespace-nowrap flex-shrink-0 text-gray-700 hover:bg-derma-50 hover:text-derma-700"
                      >
                        {item.icon && <item.icon className="w-[18px] h-[18px] text-derma-500 group-hover:text-derma-600" />}
                        <span className="flex items-center gap-2">
                          {item.label}
                          {item.id === 'support' && supportUnread > 0 && (
                            <span
                              className="text-[10px] font-semibold text-[#7B2D8E] tabular-nums"
                              aria-label={`${supportUnread} new admin ${supportUnread === 1 ? 'reply' : 'replies'}`}
                            >
                              {supportUnread > 9 ? '9+' : supportUnread} new
                            </span>
                          )}
                        </span>
                      </Link>
                    ) : (
                    <button
                      key={item.id}
                      onClick={() => setActiveTab(item.id)}
                      className={`flex min-h-11 items-center gap-2.5 px-3.5 rounded-2xl text-sm font-medium transition-colors whitespace-nowrap flex-shrink-0 ${
                        activeTab === item.id
                          ? 'bg-derma-600 text-white'
                          : 'text-gray-700 hover:bg-derma-50 hover:text-derma-700'
                      }`}
                    >
                      {item.isAI ? (
                        <ButterflyLogo className={`w-[18px] h-[18px] ${activeTab === item.id ? '' : 'text-derma-500'}`} />
                      ) : item.icon ? (
                        <item.icon className="w-[18px] h-[18px]" />
                      ) : null}
                      {item.label}
                    </button>
                    )
                  ))}
                  
                  <span className="hidden lg:block h-px mx-3.5 my-1 bg-derma-200/70" aria-hidden="true" />
                  <button
                    onClick={handleLogout}
                    className="flex min-h-11 items-center gap-2.5 px-3.5 rounded-2xl text-sm font-medium text-gray-700 hover:bg-derma-50 hover:text-derma-700 transition-colors whitespace-nowrap flex-shrink-0"
                  >
                    <LogOut className="w-[18px] h-[18px] text-derma-500" />
                    Sign Out
                  </button>
                </div>
              </div>
            </div>

            {/* Main Content */}
            <div className="flex-1 min-w-0 space-y-3 lg:space-y-5">
{activeTab === 'overview' && (
  <>
  {/* Security Reminder */}
  <SecurityReminder />

  {/* The invitation until they answer, then the treatments their answers pick. */}
  {savedAnswers && answeredCount(savedAnswers) === 0 && <TellUsCard />}
  {savedAnswers && <DashboardPicks preferences={savedAnswers} />}

  {/* Compact Seasonal & Birthday Cards — proportional to dashboard stat tiles. */}

  {showBirthdayCard && celebrationLinks.birthday && (
    <div className="bg-white rounded-xl border border-[#7B2D8E]/20 px-3.5 py-2.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-[#7B2D8E]/10 flex items-center justify-center flex-shrink-0">
          <Cake className="w-4 h-4 text-[#7B2D8E]" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-[13px] font-semibold text-gray-900 truncate">
            Happy Birthday, {user?.firstName} — your Glow Year recap is ready
          </p>
          <p className="text-[11px] text-gray-500 truncate">
            Revisit your spa milestones and enjoy a birthday treat this month.
          </p>
        </div>
      </div>
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <Link
          href={celebrationLinks.birthday}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#7B2D8E] text-white text-xs font-semibold hover:bg-[#5A1D6A] transition-colors whitespace-nowrap"
        >
          Open
          <ArrowRight className="w-3 h-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  )}

  {showChristmasCard && celebrationLinks.christmas && (
    // Christmas card: compact single row in brand purple with the same
    // hanging ornaments as the hero slide (flat, no shadow/gradient).
    <div className="relative overflow-hidden rounded-xl bg-[#7B2D8E] pl-3.5 pr-3 pt-5 pb-3 sm:pt-4 sm:pb-2.5 flex items-center justify-between gap-3">
      <CrystalLattice lineOpacity={0.1} crystalOpacity={0.3} />
      <ScallopValance radius={7} />
      <HangingBaubles className="pointer-events-none absolute top-0 right-[88px] hidden sm:block w-[86px] h-auto" />
      <div className="relative flex items-center gap-2.5 min-w-0 sm:pr-[100px]">
        <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center flex-shrink-0">
          <Snowflake className="w-4 h-4 text-white" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-[13px] font-semibold text-white leading-snug sm:truncate">
            Merry Christmas, {user?.firstName} — your Holiday Glow story is ready
          </p>
          <p className="text-[11px] text-white/75 leading-snug mt-0.5 sm:truncate">
            Revisit your festive spa recap or send a Dermaspace gift card.
          </p>
        </div>
      </div>
      <div className="relative flex items-center gap-1.5 flex-shrink-0">
        <Link
          href={celebrationLinks.christmas}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white text-[#7B2D8E] text-xs font-semibold hover:bg-[#F5ECF8] transition-colors whitespace-nowrap"
        >
          Open
          <ArrowRight className="w-3 h-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  )}

  {showNewYearCard && celebrationLinks.newYear && (
    // New Year card: the Christmas card's purple strip with a deco
    // scale pattern and pearl-ring fireworks (flat, no shadow/gradient).
    <div className="relative overflow-hidden rounded-xl bg-[#7B2D8E] pl-3.5 pr-3 pt-5 pb-3 sm:pt-4 sm:pb-2.5 flex items-center justify-between gap-3">
      <DecoScaleLattice opacity={0.16} />
      <ScallopValance radius={7} outer="#5A1D6A" inner="#D8B4FE" />
      <PearlBurst className="pointer-events-none absolute top-2 right-[96px] hidden sm:block w-10 h-10" />
      <PearlBurst className="pointer-events-none absolute bottom-0 right-[140px] hidden sm:block w-7 h-7" tone="#D8B4FE" />
      <div className="relative flex items-center gap-2.5 min-w-0 sm:pr-[100px]">
        <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center flex-shrink-0">
          <Clock className="w-4 h-4 text-white" aria-hidden="true" />
        </div>
        <div className="min-w-0">
          <p className="text-xs sm:text-[13px] font-semibold text-white leading-snug sm:truncate">
            Happy New Year {newYearEdition.targetYear}, {user?.firstName}
          </p>
          <p className="text-[11px] text-white/75 leading-snug mt-0.5 sm:truncate">
            Your {newYearEdition.recapYear} Year in Review is ready to explore.
          </p>
        </div>
      </div>
      <div className="relative flex items-center gap-1.5 flex-shrink-0">
        <Link
          href={celebrationLinks.newYear}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white text-[#7B2D8E] text-xs font-semibold hover:bg-[#F5ECF8] transition-colors whitespace-nowrap"
        >
          Open
          <ArrowRight className="w-3 h-3" aria-hidden="true" />
        </Link>
      </div>
    </div>
  )}
  
                  {/* Stats Grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 lg:gap-4">
                    <div className="bg-white rounded-3xl border border-derma-200/70 p-4 lg:p-5">
                      <div className="flex flex-col items-start gap-3 mb-3 xl:flex-row xl:items-center">
                        <div className="size-12 rounded-[1.4rem_0.8rem_0.8rem_0.8rem] bg-derma-100 flex items-center justify-center flex-shrink-0">
                          <Calendar className="w-[22px] h-[22px] text-derma-600" />
                        </div>
                        <div className="min-w-0">
                          {/* No hard-coded count here: this page does not
                              load bookings, so the tile links to the real
                              list instead of showing a made-up "0". */}
                          <p className="text-xl lg:text-2xl font-semibold tracking-tight text-gray-900 leading-tight">Bookings</p>
                          <p className="mt-0.5 text-[13px] text-gray-600 leading-tight">Upcoming &amp; past</p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 text-[13px] font-semibold">
                        <Link href="/dashboard/bookings" className="-my-2 py-2 text-[13px] text-derma-600 font-semibold underline decoration-derma-300 underline-offset-4 hover:decoration-derma-600 whitespace-nowrap">
                          View all
                        </Link>
                        <span className="text-derma-300" aria-hidden="true">·</span>
                        <Link href="/booking" className="-my-2 py-2 text-[13px] text-derma-600 font-semibold underline decoration-derma-300 underline-offset-4 hover:decoration-derma-600 whitespace-nowrap">
                          Book now
                        </Link>
                      </div>
                    </div>
                    
                    <div className="bg-white rounded-3xl border border-derma-200/70 p-4 lg:p-5">
                      <div className="flex flex-col items-start gap-3 mb-3 xl:flex-row xl:items-center">
                        <div className="size-12 rounded-[1.4rem_0.8rem_0.8rem_0.8rem] bg-derma-100 flex items-center justify-center flex-shrink-0">
                          <Star className="w-[22px] h-[22px] text-derma-600" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xl lg:text-2xl font-semibold tracking-tight text-gray-900 leading-tight tabular-nums">
                            {(user?.membership?.glowPoints ?? 0).toLocaleString('en-NG')}
                          </p>
                          <p className="mt-0.5 text-[13px] text-gray-600 leading-tight">Glow Points</p>
                        </div>
                      </div>
                      <Link href="/membership" className="block w-fit -my-2 py-2 text-[13px] text-derma-600 font-semibold underline decoration-derma-300 underline-offset-4 hover:decoration-derma-600">
                        Earn more
                      </Link>
                    </div>
                    
                    {(() => {
                      const tier = user?.membership?.tier
                      const status = user?.membership?.status
                      const isActive = !!tier && status === 'active'
                      const tierLabel = isActive && tier
                        ? tier.charAt(0).toUpperCase() + tier.slice(1)
                        : 'Standard'
                      return (
                        <div className="col-span-2 sm:col-span-1 bg-white rounded-3xl border border-derma-200/70 p-4 lg:p-5">
                          <div className="flex items-center gap-3 mb-3 sm:flex-col sm:items-start xl:flex-row xl:items-center">
                            <div className="size-12 rounded-[1.4rem_0.8rem_0.8rem_0.8rem] bg-derma-100 flex items-center justify-center flex-shrink-0">
                              {isActive ? (
                                <Crown className="w-[22px] h-[22px] text-derma-600" />
                              ) : (
                                <Gift className="w-[22px] h-[22px] text-derma-600" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="text-xl lg:text-2xl font-semibold tracking-tight text-gray-900 leading-tight">
                                {tierLabel}
                              </p>
                              <p className="mt-0.5 text-[13px] text-gray-600 leading-tight">
                                {isActive ? 'Active member' : 'Member'}
                              </p>
                            </div>
                          </div>
                          <Link
                            href={isActive ? '/dashboard/wallet' : '/membership'}
                            className="block w-fit -my-2 py-2 text-[13px] text-derma-600 font-semibold underline decoration-derma-300 underline-offset-4 hover:decoration-derma-600"
                          >
                            {isActive ? 'View wallet' : 'Upgrade'}
                          </Link>
                        </div>
                      )
                    })()}
                  </div>

                  {/* Quick Actions */}
                  <div className="bg-white rounded-3xl border border-derma-200/70 p-4 lg:p-5">
                    <h2 className="font-semibold text-gray-900 text-base lg:text-lg mb-3 lg:mb-4">Quick Actions</h2>
                    <div className="grid grid-cols-3 gap-2.5 lg:gap-4">
                      <Link href="/booking" className="group px-2 py-4 lg:py-6 rounded-2xl bg-derma-50 hover:bg-derma-100 transition-colors text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600">
                        <span className="mx-auto mb-2.5 flex size-12 items-center justify-center rounded-full bg-white text-derma-600 transition-colors group-hover:bg-derma-600 group-hover:text-white">
                          <Calendar className="w-[22px] h-[22px]" />
                        </span>
                        <p className="text-[13px] sm:text-sm font-semibold text-gray-900">Book</p>
                      </Link>
                      <Link href="/gift-cards" className="group px-2 py-4 lg:py-6 rounded-2xl bg-derma-50 hover:bg-derma-100 transition-colors text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600">
                        <span className="mx-auto mb-2.5 flex size-12 items-center justify-center rounded-full bg-white text-derma-600 transition-colors group-hover:bg-derma-600 group-hover:text-white">
                          <Gift className="w-[22px] h-[22px]" />
                        </span>
                        <p className="text-[13px] sm:text-sm font-semibold text-gray-900">Gift Cards</p>
                      </Link>
                      <Link
                        href="/dashboard/support"
                        className={`group relative px-2 py-4 lg:py-6 rounded-2xl transition-colors text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600 ${
                          supportUnread > 0
                            ? 'bg-derma-200 hover:bg-derma-300'
                            : 'bg-derma-50 hover:bg-derma-100'
                        }`}
                      >
                        <span className="mx-auto mb-2.5 flex size-12 items-center justify-center rounded-full bg-white text-derma-600 transition-colors group-hover:bg-derma-600 group-hover:text-white">
                          <Ticket className="w-[22px] h-[22px]" />
                        </span>
                        <p className="text-[13px] sm:text-sm font-semibold text-gray-900">
                          {supportUnread > 0 ? (
                            <>
                              <span className="text-[#7B2D8E] font-semibold tabular-nums">
                                {supportUnread > 9 ? '9+' : supportUnread}
                              </span>{' '}
                              {supportUnread === 1 ? 'new reply' : 'new replies'}
                            </>
                          ) : (
                            'Support'
                          )}
                        </p>
                      </Link>
                    </div>
                  </div>

                  {/* Feature Requests promo — gives signed-in clients a
                      clear, on-brand entry point to the product roadmap
                      board (previously only linkable from the footer).
                      Flat brand tint, no gradient or shadow, per house
                      style. */}
                  <Link
                    href="/feature-requests"
                    className="group flex flex-wrap items-center gap-x-3.5 gap-y-1 bg-derma-100 rounded-3xl p-4 lg:p-5 hover:bg-derma-200 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600"
                  >
                    <div className="size-12 rounded-[1.4rem_0.8rem_0.8rem_0.8rem] bg-derma-600 flex items-center justify-center flex-shrink-0">
                      <Lightbulb className="w-[22px] h-[22px] text-white" />
                    </div>
                    <div className="min-w-0 flex-1 basis-[calc(100%-3.875rem)] sm:basis-0">
                      <p className="text-[15px] font-semibold text-gray-900 leading-tight">
                        Have an idea for Dermaspace?
                      </p>
                      <p className="text-[13px] text-gray-700 leading-snug mt-0.5">
                        Share it, upvote others, and follow it to launch.
                      </p>
                    </div>
                    <span className="inline-flex min-h-9 items-center gap-1.5 pl-[3.875rem] text-sm font-semibold text-derma-700 flex-shrink-0 sm:pl-0">
                      Open board
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </Link>

                  {/* Activity Feed - Requests, Notifications, Progress */}
                  <ActivityFeed />
                </>
              )}
              
              {/* The "Book" tab was an inline duplicate of /booking
                  with a "coming soon" placeholder. Booking now has a
                  full real flow at /booking and a permanent CTA on the
                  mobile bottom nav, so there's no need for a sidebar
                  tab that re-creates a stripped-down version of it. */}

              {activeTab === 'ai' && (
                <div className="space-y-2.5">
                  {/* AI Assistant Card */}
                  <div className="bg-white rounded-2xl border border-gray-100 p-4 md:p-5">
                    <div className="flex items-start gap-3 mb-4">
                      <div className="w-12 h-12 rounded-2xl bg-[#7B2D8E] flex items-center justify-center flex-shrink-0">
                        <ButterflyLogo className="w-6 h-6 text-white" />
                      </div>
                      <div>
                        <h2 className="font-semibold text-gray-900 text-base">Derma AI</h2>
                        <p className="text-xs text-gray-500">Your personal skincare assistant</p>
                      </div>
                    </div>

                    <p className="text-[13px] text-gray-600 mb-4 leading-relaxed">
                      Derma AI is here to help you with skincare advice, treatment recommendations,
                      booking appointments, and answering any questions about our services.
                    </p>

                    <div className="grid sm:grid-cols-2 gap-2.5 mb-4">
                      <div className="p-3 rounded-xl bg-gray-50">
                        <h4 className="text-[13px] font-medium text-gray-900 mb-0.5">Ask anything</h4>
                        <p className="text-[11.5px] text-gray-500 leading-snug">Get instant answers about treatments, prices, and more</p>
                      </div>
                      <div className="p-3 rounded-xl bg-gray-50">
                        <h4 className="text-[13px] font-medium text-gray-900 mb-0.5">Voice Chat</h4>
                        <p className="text-[11.5px] text-gray-500 leading-snug">Talk hands-free with voice-to-voice feature</p>
                      </div>
                    </div>

                    <button
                      onClick={() => window.dispatchEvent(new CustomEvent('openDermaAI'))}
                      className="w-full py-2.5 bg-[#7B2D8E] text-white text-sm font-medium rounded-xl hover:bg-[#6B2278] transition-colors flex items-center justify-center gap-2"
                    >
                      <MessageSquare className="w-4 h-4" />
                      Start Chatting
                    </button>
                  </div>

                  {/* Chat History */}
                  <div className="bg-white rounded-2xl border border-gray-100 p-4 md:p-5">
                    <h3 className="font-semibold text-gray-900 text-[14px] mb-3">Chat History</h3>
                    {chatHistory.length === 0 ? (
                      <div className="text-center py-8">
                        <MessageSquare className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                        <p className="text-sm text-gray-500">No chat history yet</p>
                        <p className="text-xs text-gray-400 mt-1">Your conversations will appear here</p>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {chatHistory.map((chat) => (
                          <div
                            key={chat.id}
                            className="flex items-center gap-3 p-3 rounded-xl hover:bg-gray-50 transition-colors cursor-pointer"
                            onClick={() => window.dispatchEvent(new CustomEvent('openDermaAI'))}
                          >
                            <div className="w-9 h-9 rounded-lg bg-[#7B2D8E]/10 flex items-center justify-center flex-shrink-0">
                              <MessageSquare className="w-4 h-4 text-[#7B2D8E]" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-medium text-gray-900 truncate">{chat.title}</p>
                              <p className="text-xs text-gray-400">{chat.date}</p>
                            </div>
                            <ChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0" />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* The "appointments" / "My Bookings" tab now lives at
                  /dashboard/bookings as a dedicated page so it can show
                  real data, filters, and deep-link to receipts. The
                  sidebar entry above is a real <Link>, and the
                  ?tab=appointments query param is redirected to the
                  same place by the URL effect at the top of the
                  component. The mobile bottom nav also points there. */}

              {activeTab === 'favorites' && (
                <div className="bg-white rounded-2xl border border-gray-100 p-3.5 md:p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-semibold text-gray-900">Favorites</h2>
                    {favorites.length > 0 && (
                      <span className="text-xs text-gray-500">
                        {favorites.length} saved
                      </span>
                    )}
                  </div>

                  {/* Three render states: loading skeleton, empty state,
                      and a populated list grouped by item type so
                      Treatments, Packages and Categories stay visually
                      separate. The list shares its data source with
                      every FavoriteButton on the site. */}
                  {favoritesLoading ? (
                    <div className="space-y-3">
                      {[0, 1, 2].map((i) => (
                        <div
                          key={i}
                          className="h-16 rounded-xl bg-gray-50 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : favorites.length === 0 ? (
                    <div className="text-center py-10">
                      <Heart className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                      <p className="text-sm text-gray-500">No favorites yet</p>
                      <Link
                        href="/services"
                        className="inline-flex items-center gap-1 text-sm text-[#7B2D8E] font-medium mt-2"
                      >
                        Browse services <ArrowRight className="w-3 h-3" />
                      </Link>
                    </div>
                  ) : (
                    <FavoritesList
                      favorites={favorites}
                      onRemove={removeFavorite}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

<Footer />
      {/* DermaAI is mounted globally in the root layout now (see
          components/shared/derma-ai-mount.tsx) so the floating assistant
          follows the user on every page, not just /dashboard. */}


    </main>
  )
}

// Groups the flat favorites list by itemType and renders each group in
// its own subsection so Treatments, Packages and Categories stay
// visually distinct. Each row links back to where the item was
// favorited (treatment → its subservice page, package → /packages,
// category → that service category) and exposes a small trash button
// that calls the optimistic `removeFavorite` mutation from
// useFavorites.
function FavoritesList({
  favorites,
  onRemove,
}: {
  favorites: Favorite[]
  onRemove: (itemType: Favorite['itemType'], itemId: string) => Promise<void>
}) {
  // Fixed display order so the UI is stable regardless of the order
  // items were saved in (which is arbitrary per-user).
  const groupOrder: Array<{ type: Favorite['itemType']; label: string; icon: typeof Heart }> = [
    { type: 'treatment', label: 'Treatments', icon: Flower2 },
    { type: 'package', label: 'Packages', icon: Package },
    { type: 'category', label: 'Categories', icon: Heart },
  ]

  const [removing, setRemoving] = useState<string | null>(null)
  // Confirmation dialog state — Product feedback was that tapping the
  // tiny trash icon was too easy to do by accident on a phone, and
  // the row would vanish before the user realised. We now stage the
  // request in `pendingDelete` and only fire `onRemove` once the user
  // confirms in the modal. The modal uses the brand purple so the
  // primary "Remove" action stays consistent with every other
  // destructive confirm in the app.
  const [pendingDelete, setPendingDelete] = useState<Favorite | null>(null)

  const requestRemove = (fav: Favorite) => {
    if (removing) return
    setPendingDelete(fav)
  }

  const cancelRemove = () => {
    setPendingDelete(null)
  }

  const confirmRemove = async () => {
    const fav = pendingDelete
    if (!fav) return
    const key = `${fav.itemType}:${fav.itemId}`
    setPendingDelete(null)
    setRemoving(key)
    try {
      await onRemove(fav.itemType, fav.itemId)
    } catch {
      // The hook already rolls back the optimistic update on failure,
      // so the item just snaps back into the list — no extra UI needed.
    } finally {
      setRemoving(null)
    }
  }

  // Resolve the row title for the confirm dialog — same fallback logic
  // we use in the list so the modal can reference the row by its
  // human-readable label even when only the slug exists on disk.
  const pendingLabel = pendingDelete
    ? pendingDelete.label ||
      pendingDelete.itemId
        .replace(/^.*:/, '')
        .replace(/-/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase())
    : ''

  return (
    <div className="space-y-5">
      {groupOrder.map((group) => {
        const items = favorites.filter((f) => f.itemType === group.type)
        if (items.length === 0) return null
        const Icon = group.icon
        return (
          <div key={group.type}>
            <div className="flex items-center gap-2 mb-2">
              <Icon className="w-3.5 h-3.5 text-[#7B2D8E]" />
              <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                {group.label}
              </h3>
              <span className="text-xs text-gray-400">· {items.length}</span>
            </div>
            <ul className="divide-y divide-gray-100 rounded-xl border border-gray-100 overflow-hidden">
              {items.map((fav) => {
                const key = `${fav.itemType}:${fav.itemId}`
                const isRemoving = removing === key
                // Fall back to a readable version of itemId when the
                // item was favorited before `label` existed on the row
                // (older clients), so we never render an empty line.
                const displayLabel =
                  fav.label ||
                  fav.itemId.replace(/^.*:/, '').replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
                const href = fav.href || '/services'
                // Human-friendly subtitle per item type — shows what the
                // row is *about* instead of dumping the raw URL path
                // (which was noisy and looked technical, e.g.
                // "/services/body-treatments"). Readers now see
                // "Service category" / "Treatment" / "Package".
                const subtitle =
                  fav.itemType === 'category'
                    ? 'Service category'
                    : fav.itemType === 'package'
                      ? 'Spa package'
                      : 'Treatment'
                return (
                  <li key={key} className="flex items-center gap-1 p-3 hover:bg-gray-50 transition-colors">
                    <Link
                      href={href}
                      className="flex-1 min-w-0 flex items-center gap-3"
                    >
                      <div className="w-10 h-10 rounded-lg bg-[#7B2D8E]/10 text-[#7B2D8E] flex items-center justify-center flex-shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-gray-900 truncate">
                          {displayLabel}
                        </p>
                        <p className="text-[11px] text-gray-500 truncate">
                          {subtitle}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0" aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => requestRemove(fav)}
                      disabled={isRemoving}
                      aria-label={`Remove ${displayLabel} from favorites`}
                      className="p-2 rounded-lg text-gray-400 hover:text-[#7B2D8E] hover:bg-[#7B2D8E]/5 transition-colors disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )
      })}

      {/* Confirm delete dialog. We render it in the same tree (no
          portal) because it's local to FavoritesList and nothing
          above it sets `overflow-hidden` on the scroll container —
          the fixed positioning lifts it above every other surface
          via z-[70]. The backdrop traps the click so the row
          underneath isn't accidentally activated when the user
          taps "Cancel" near the row. */}
      {pendingDelete && (
        <div className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={cancelRemove}
            aria-hidden="true"
          />
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="favorite-remove-title"
            className="relative w-full sm:max-w-sm bg-white rounded-t-2xl sm:rounded-2xl border border-gray-100 mx-0 sm:mx-4 p-5"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-[#7B2D8E]/10 text-[#7B2D8E] flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="favorite-remove-title"
                  className="text-base font-semibold text-gray-900"
                >
                  Remove from favorites?
                </h3>
                <p className="mt-1 text-sm text-gray-600">
                  &quot;<span className="font-medium text-gray-900">{pendingLabel}</span>&quot; will be removed from your saved list. You can always add it back later.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={cancelRemove}
                className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-lg hover:bg-gray-200 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmRemove}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#7B2D8E] rounded-lg hover:bg-[#6B2278] transition-colors"
                autoFocus
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
