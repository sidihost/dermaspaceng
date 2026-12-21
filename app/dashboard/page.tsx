'use client'

/*
 * Signed-in member dashboard (/dashboard).
 *
 * 2026-12 v2: member card with the moon and butterfly in 1px line art,
 * figures in Playfair, statuses and tiers as plain text (no pills).
 *
 * Strict Dermaspace visual language:
 *   - Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac (#FAF6FB),
 *     flat white surfaces and 1px hairline borders.
 *   - ZERO gradients, ZERO shadows, ZERO Sparkles or Zap icons.
 *   - Lexend Deca for UI text, Playfair Display (font-serif) for the
 *     greeting, figures and seasonal headlines.
 *
 * Data: /api/auth/me (user, membership, celebration links), /api/tickets
 * (support unread), /api/derma/sessions (Derma AI history); favourites via
 * useFavorites; ActivityFeed and SecurityReminder fetch their own data.
 */

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import Header from '@/components/layout/header'
import Footer from '@/components/layout/footer'
import ActivityFeed from '@/components/dashboard/activity-feed'
import { SecurityReminder } from '@/components/dashboard/security-reminder'
// Personalised member card + wallet ledger, rendered inside the
// welcome hero for active subscribers (Silver / Gold / Platinum);
// everyone else sees the "Standard / Upgrade" summary there instead.
// Source of truth is /api/auth/me.
import { MembershipCard, type MembershipBlock } from '@/components/dashboard/membership-card'
import { DermaspaceLineMark } from '@/components/dashboard/dermaspace-line-mark'


import { 
  User, Calendar, Heart, Settings, LogOut, Gift, Clock, 
  MapPin, ChevronRight, Star, ArrowRight, X, MessageSquare, Wallet, Sliders, Ticket,
  Package, Flower2, Trash2, Receipt, Crown, Lightbulb, Cake, Snowflake
} from 'lucide-react'
import { getLocalCalendarDate } from '@/lib/birthday'
import { getNewYearEdition } from '@/lib/celebrations'
import useSWR from 'swr'
import { useFavorites, type Favorite } from '@/hooks/use-favorites'
import { AvatarPicker } from '@/components/profile/avatar-picker'
import PageLoader from '@/components/shared/page-loader'
import { UserAvatar } from '@/components/shared/user-avatar'
import {
  broadcastUserUpdated,
  clearCachedUser,
  readCachedUser,
  writeCachedUser,
} from '@/lib/auth-cache'
import { logoutAndRedirect } from '@/lib/logout'
import {
  formatAccountSubtitle,
  getVisibleEmail,
  shouldPromptEmailVerification,
  shouldRequireProfileCompletion,
} from '@/lib/auth-onboarding'

const skinTypes = ['Oily', 'Dry', 'Combination', 'Normal', 'Sensitive']
const concerns = ['Acne', 'Aging', 'Hyperpigmentation', 'Dullness', 'Dehydration', 'Uneven Texture']
const preferredServices = ['Facials', 'Body Treatments', 'Massages', 'Manicure & Pedicure', 'Waxing', 'Laser']

// Butterfly Logo
function ButterflyLogo({ className = "w-6 h-6" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" fill="currentColor">
      <path d="M16 4c-3.3 0-6 2.7-6 6 0 2 1 3.7 2.4 4.9-.8.4-1.7 1.1-2.4 1.7-2-1.6-4.7-2.6-7.3-2.6-.8 0-1.3.5-1.3 1.3s.5 1.3 1.3 1.3c1.9 0 3.6.7 5.1 1.7C6 20 5.3 22.3 5.3 24.7c0 .8.5 1.3 1.3 1.3s1.3-.5 1.3-1.3c0-1.9.5-3.6 1.5-5.1.7.4 1.5.8 2.3 1.1-.7 1.5-1.1 3.2-1.1 4.9 0 3.3 2.7 5.7 5.3 5.7s5.3-2.4 5.3-5.7c0-1.7-.4-3.5-1.1-4.9.8-.3 1.6-.7 2.3-1.1 1 1.5 1.5 3.2 1.5 5.1 0 .8.5 1.3 1.3 1.3s1.3-.5 1.3-1.3c0-2.4-.7-4.7-2.4-6.3 1.5-1 3.2-1.7 5.1-1.7.8 0 1.3-.5 1.3-1.3s-.5-1.3-1.3-1.3c-2.7 0-5.3 1.1-7.3 2.6-.7-.7-1.6-1.3-2.4-1.7C21 13.7 22 12 22 10c0-3.3-2.7-6-6-6zm0 2.7c1.9 0 3.3 1.5 3.3 3.3S17.9 13.3 16 13.3s-3.3-1.5-3.3-3.3S14.1 6.7 16 6.7z"/>
    </svg>
  )
}

// Greeting and date in the spa's own timezone (Africa/Lagos), so a
// member abroad still sees the day as the Lagos studios see it.
function getLagosGreeting(now: Date = new Date()): { greeting: string; dateLabel: string } {
  const hour = Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', hour: 'numeric', hourCycle: 'h23' }).format(now),
  )
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const dateLabel = new Intl.DateTimeFormat('en-NG', {
    timeZone: 'Africa/Lagos',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(now)
  return { greeting, dateLabel }
}

// Seasonal edition card (birthday, Christmas, New Year). Flat soft
// lilac surface, hairline brand border, serif headline, one primary
// and one secondary action.
function CelebrationCard({
  icon: Icon,
  eyebrow,
  title,
  body,
  primary,
  secondary,
}: {
  icon: typeof Gift
  eyebrow: string
  title: string
  body: string
  primary: { href: string; label: string }
  secondary: { href: string; label: string }
}) {
  return (
    <section className="relative overflow-hidden rounded-[24px] border border-[#7B2D8E]/15 bg-[#FAF6FB] p-4 sm:p-5 lg:p-6 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500">
      <Icon className="pointer-events-none absolute -right-4 -bottom-6 w-32 h-32 text-[#7B2D8E]/[0.06]" aria-hidden="true" />
      <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4 lg:gap-6">
        <div className="flex items-start gap-3.5 lg:gap-4 min-w-0">
          <span className="w-11 h-11 lg:w-12 lg:h-12 rounded-full border border-[#7B2D8E]/20 bg-white flex items-center justify-center flex-shrink-0">
            <Icon className="w-5 h-5 text-[#7B2D8E]" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[10.5px] lg:text-[11px] font-semibold uppercase tracking-[0.18em] text-[#7B2D8E]">
              {eyebrow}
            </p>
            <h2 className="mt-1 font-serif text-[20px] lg:text-[22px] font-semibold text-gray-900 leading-snug">
              {title}
            </h2>
            <p className="text-[12.5px] lg:text-[13px] text-gray-600 mt-1 leading-relaxed max-w-xl">
              {body}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
          <Link
            href={primary.href}
            className="group inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#7B2D8E] text-white text-[13px] font-semibold hover:bg-[#5A1D6A] transition-colors"
          >
            {primary.label}
            <ArrowRight className="w-3.5 h-3.5 motion-safe:transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
          <Link
            href={secondary.href}
            className="inline-flex items-center h-10 px-4 rounded-xl border border-[#7B2D8E]/20 bg-white text-[#7B2D8E] text-[13px] font-semibold hover:border-[#7B2D8E]/50 transition-colors"
          >
            {secondary.label}
          </Link>
        </div>
      </div>
    </section>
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
    if (tabParam && ['overview', 'favorites', 'rewards', 'preferences'].includes(tabParam)) {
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
  const [showPreferences, setShowPreferences] = useState(false)
  const [showAIWelcome, setShowAIWelcome] = useState(false)
  // Avatar intro is shown once to every user (new and existing) so
  // they know they can now pick a curated 3D avatar. Gated by a
  // localStorage key — once dismissed, it never comes back. The
  // AvatarPicker itself is a separate overlay so the intro modal
  // doesn't have to render it inline.
  const [showAvatarIntro, setShowAvatarIntro] = useState(false)
  const [showAvatarPicker, setShowAvatarPicker] = useState(false)
  
  const [preferences, setPreferences] = useState({
    skinType: '',
    concerns: [] as string[],
    preferredServices: [] as string[],
    preferredLocation: '',
    notifications: true
  })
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
          writeCachedUser(data.user)
          if (changed) {
            broadcastUserUpdated()
          }
          setUser(data.user)
          setCelebrationLinks(data.celebrationLinks ?? {})

          if (data.preferences) {
            setPreferences(data.preferences)
          }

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
                  date: s.createdAt ? new Date(s.createdAt).toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos' }) : '',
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

  const toggleConcern = (concern: string) => {
    setPreferences(prev => ({
      ...prev,
      concerns: prev.concerns.includes(concern)
        ? prev.concerns.filter(c => c !== concern)
        : [...prev.concerns, concern]
    }))
  }

  const toggleService = (service: string) => {
    setPreferences(prev => ({
      ...prev,
      preferredServices: prev.preferredServices.includes(service)
        ? prev.preferredServices.filter(s => s !== service)
        : [...prev.preferredServices, service]
    }))
  }

  const savePreferences = async () => {
    setShowPreferences(false)
    
    try {
      const res = await fetch('/api/user/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...preferences,
          skipped: false
        })
      })
      if (!res.ok) {
        console.error('Failed to save preferences:', await res.text())
      }
    } catch (error) {
      console.error('Failed to save preferences:', error)
    }
  }

  const skipPreferences = async () => {
    setShowPreferences(false)
    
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
    // Show preferences modal instead
    setShowPreferences(true)
  }

  const openPreferencesModal = async () => {
    // Fetch latest preferences from database
    try {
      const res = await fetch('/api/user/preferences')
      if (res.ok) {
        const data = await res.json()
        if (data.preferences) {
          setPreferences(data.preferences)
        }
      }
    } catch (error) {
      console.error('Failed to fetch preferences:', error)
    }
    setShowPreferences(true)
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
                than spoiling three real options. Sized at 80/96/80
                (was 56/64/56) so the portraits actually read as
                adult faces — the tighter set looked like emoji.
                Each avatar represents one of the three majority
                Nigerian groups (Yoruba gele, Hausa hijab, Igbo
                ichafu) so users see themselves immediately. */}
            <div className="flex items-center justify-center mb-5">
              <div className="flex -space-x-4">
                <span className="w-20 h-20 rounded-full border-[3px] border-white overflow-hidden">
                  <img src="/avatars/tour-1.jpg" alt="" aria-hidden="true" className="w-full h-full object-cover" />
                </span>
                <span className="w-24 h-24 rounded-full border-[3px] border-white overflow-hidden outline outline-2 outline-[#7B2D8E]/30 relative z-[1]">
                  <img src="/avatars/tour-2.jpg" alt="" aria-hidden="true" className="w-full h-full object-cover" />
                </span>
                <span className="w-20 h-20 rounded-full border-[3px] border-white overflow-hidden">
                  <img src="/avatars/tour-3.jpg" alt="" aria-hidden="true" className="w-full h-full object-cover" />
                </span>
              </div>
            </div>
            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#7B2D8E]/10 text-[#7B2D8E] text-[11px] font-semibold mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#7B2D8E]" aria-hidden="true" />
              New
            </div>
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

      {/* Preferences Modal */}
      {showPreferences && (
        <div className="fixed inset-0 z-[60] flex items-end md:items-center justify-center">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={skipPreferences} />
          <div className="relative w-full md:max-w-lg bg-white md:rounded-2xl rounded-t-3xl max-h-[85vh] flex flex-col">
            <div className="flex-shrink-0 bg-white border-b border-gray-100 px-5 py-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-gray-900">Personalize Your Experience</h2>
                <p className="text-xs text-gray-500">Help us recommend the best treatments</p>
              </div>
              <button onClick={skipPreferences} className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100">
                <X className="w-4 h-4 text-gray-500" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 pb-4 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Skin Type</label>
                <div className="flex flex-wrap gap-2">
                  {skinTypes.map(type => (
                    <button
                      key={type}
                      onClick={() => setPreferences(p => ({ ...p, skinType: type }))}
                      className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                        preferences.skinType === type
                          ? 'bg-[#7B2D8E] text-white'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Skin Concerns</label>
                <div className="flex flex-wrap gap-2">
                  {concerns.map(concern => (
                    <button
                      key={concern}
                      onClick={() => toggleConcern(concern)}
                      className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                        preferences.concerns.includes(concern)
                          ? 'bg-[#7B2D8E] text-white'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {concern}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Interested Services</label>
                <div className="flex flex-wrap gap-2">
                  {preferredServices.map(service => (
                    <button
                      key={service}
                      onClick={() => toggleService(service)}
                      className={`px-4 py-2 rounded-full text-sm font-medium transition-colors ${
                        preferences.preferredServices.includes(service)
                          ? 'bg-[#7B2D8E] text-white'
                          : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                      }`}
                    >
                      {service}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Preferred Location</label>
                <div className="grid grid-cols-2 gap-3">
                  {['Victoria Island', 'Ikoyi'].map(loc => (
                    <button
                      key={loc}
                      onClick={() => setPreferences(p => ({ ...p, preferredLocation: loc }))}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        preferences.preferredLocation === loc
                          ? 'border-[#7B2D8E] bg-[#7B2D8E]/5'
                          : 'border-gray-200 hover:border-gray-300'
                      }`}
                    >
                      <MapPin className={`w-4 h-4 mb-1 ${preferences.preferredLocation === loc ? 'text-[#7B2D8E]' : 'text-gray-400'}`} />
                      <p className="text-sm font-medium text-gray-900">{loc}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex-shrink-0 bg-white border-t border-gray-100 p-4 flex gap-3">
              <button
                onClick={skipPreferences}
                className="flex-1 py-3 text-sm font-medium text-gray-600 bg-gray-100 rounded-xl hover:bg-gray-200 transition-colors"
              >
                Skip
              </button>
              <button
                onClick={savePreferences}
                className="flex-1 py-3 text-sm font-medium text-white bg-[#7B2D8E] rounded-xl hover:bg-[#6B2278] transition-colors"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
      
      {/* Dashboard layout (2026-12 redesign, v2). Same skeleton as
          before: welcome, membership, then the sidebar menu beside the
          overview. Flat white and soft-lilac surfaces with 1px
          hairlines:
            1. Welcome hero: Lagos-time greeting, avatar, the primary
               "Book appointment" action. Members see their member card
               and wallet ledger inside it; everyone else sees a
               three-cell summary (membership, Glow Points, bookings).
            2. Sidebar menu (horizontal pills on phones).
            3. Overview: security nudge, seasonal editions, Quick
               actions beside Ask Derma AI, the activity feed and the
               feature-requests invite.
          Type scale: 11/12.5/14 Lexend for UI, 20 Playfair for section
          titles, 30-48 Playfair for the greeting and figures.
          Entrance motion uses tw-animate-css behind `motion-safe:` so
          reduced-motion users get a static page. */}
      <div className="px-3 pt-3 pb-28 md:px-5 md:pt-5 md:pb-12 lg:px-8 lg:pt-8 lg:pb-20">
        <div className="max-w-7xl mx-auto">
          {(() => {
            const tier = user?.membership?.tier
            const isActiveMember = !!tier && user?.membership?.status === 'active'
            const tierLabel = isActiveMember && tier
              ? tier.charAt(0).toUpperCase() + tier.slice(1)
              : 'Standard'
            const glowPoints = Math.max(0, Math.round(user?.membership?.glowPoints ?? 0))
            const { greeting, dateLabel } = getLagosGreeting()
            return (
              <section
                aria-labelledby="dashboard-welcome"
                className="relative overflow-hidden rounded-[28px] border border-[#7B2D8E]/10 bg-[#FAF6FB] p-3 sm:p-4 lg:p-5 mb-5 lg:mb-8 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-700"
              >
                {/* Quiet engraved crescent behind the greeting */}
                <DermaspaceLineMark className="pointer-events-none absolute -top-24 -right-16 h-72 w-72 text-[#7B2D8E]/[0.07] hidden sm:block" />

                <div className="relative flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5 lg:gap-8 px-2 pt-2 pb-4 sm:px-3 sm:pt-3 sm:pb-5 lg:px-4 lg:pt-4 lg:pb-7">
                  <div className="flex items-center gap-4 lg:gap-6 min-w-0">
                    <button
                      type="button"
                      onClick={() => setShowAvatarPicker(true)}
                      className="group relative w-16 h-16 lg:w-[88px] lg:h-[88px] rounded-full bg-[#7B2D8E] flex items-center justify-center text-white font-semibold text-base lg:text-xl flex-shrink-0 overflow-hidden outline outline-1 outline-offset-[3px] outline-[#7B2D8E]/25 focus-visible:outline-2 focus-visible:outline-[#7B2D8E]"
                      aria-label="Change avatar"
                    >
                      <UserAvatar
                        avatarUrl={user?.avatarUrl}
                        firstName={user?.firstName}
                        lastName={user?.lastName}
                        role={user?.role}
                        gender={user?.gender}
                        sizePx={176}
                        priority
                        alt={user?.firstName ? `${user.firstName}'s avatar` : ''}
                      />
                      <span className="absolute inset-0 flex items-center justify-center bg-[#5A1D6A]/70 text-[11px] font-semibold text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity">
                        Edit
                      </span>
                    </button>
                    <div className="min-w-0">
                      <p className="text-[12.5px] lg:text-[13px] font-medium text-[#7B2D8E]">
                        {greeting}
                        <span className="hidden sm:inline text-gray-400"> · {dateLabel}</span>
                      </p>
                      <h1
                        id="dashboard-welcome"
                        className="mt-1 font-serif text-[30px] leading-[1.08] sm:text-[38px] lg:text-[48px] lg:leading-[1.02] font-semibold tracking-[-0.015em] text-gray-900"
                      >
                        Welcome back,{' '}
                        <span className="italic font-medium text-[#7B2D8E]">{user?.firstName}</span>
                      </h1>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                        <p className="text-[13px] lg:text-sm text-gray-500 truncate">
                          {formatAccountSubtitle(user)}
                        </p>
                        {shouldPromptEmailVerification(user) && (
                          <Link
                            href={`/verify-email?email=${encodeURIComponent(getVisibleEmail(user))}&send=1`}
                            className="group inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#7B2D8E] hover:text-[#5A1D6A] shrink-0"
                          >
                            Verify your email
                            <ChevronRight className="w-3.5 h-3.5 motion-safe:transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 lg:gap-2.5 flex-shrink-0">
                    <Link
                      href="/booking"
                      className="group flex-1 lg:flex-none inline-flex items-center justify-center gap-2 h-12 px-5 lg:px-6 rounded-2xl bg-[#7B2D8E] text-white text-sm font-semibold hover:bg-[#5A1D6A] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]/40"
                    >
                      <Calendar className="w-4 h-4" aria-hidden="true" />
                      Book appointment
                      <ArrowRight className="hidden sm:block w-4 h-4 motion-safe:transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                    </Link>
                    <Link
                      href="/gift-cards"
                      className="inline-flex items-center justify-center gap-2 h-12 px-4 lg:px-5 rounded-2xl border border-[#7B2D8E]/20 bg-white text-[#7B2D8E] text-sm font-semibold hover:border-[#7B2D8E]/50 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]/40"
                    >
                      <Gift className="w-4 h-4" aria-hidden="true" />
                      <span className="hidden sm:inline">Send a gift</span>
                      <span className="sm:hidden">Gift</span>
                    </Link>
                  </div>
                </div>

                {isActiveMember && user?.membership ? (
                  <div className="relative">
                    <MembershipCard
                      membership={user.membership}
                      firstName={user.firstName}
                      lastName={user.lastName}
                      avatarUrl={user.avatarUrl ?? null}
                    />
                  </div>
                ) : (
                  /* Summary for everyone without an active membership:
                     three equal cells divided by hairlines. */
                  <dl className="relative grid grid-cols-3 rounded-[22px] border border-[#7B2D8E]/10 bg-white divide-x divide-[#7B2D8E]/10">
                    {[
                      {
                        label: 'Membership',
                        value: tierLabel,
                        href: isActiveMember ? '/dashboard/wallet' : '/membership',
                        cta: isActiveMember ? 'View wallet' : 'Upgrade',
                      },
                      {
                        label: 'Glow Points',
                        value: glowPoints.toLocaleString('en-NG'),
                        href: '/membership',
                        cta: 'Earn more',
                      },
                      {
                        label: 'Bookings',
                        value: 'My visits',
                        href: '/dashboard/bookings',
                        cta: 'View all',
                      },
                    ].map((stat) => (
                      <div key={stat.label} className="min-w-0 p-3.5 sm:p-5 lg:px-7 lg:py-6">
                        <dt className="text-[11.5px] sm:text-[12.5px] font-medium text-gray-500 truncate">
                          {stat.label}
                        </dt>
                        <dd className="mt-1.5 font-serif text-[20px] sm:text-[28px] lg:text-[34px] font-semibold text-gray-900 leading-none truncate lining-nums tabular-nums">
                          {stat.value}
                        </dd>
                        <dd className="mt-3">
                          <Link
                            href={stat.href}
                            className="group inline-flex items-center gap-0.5 text-[12px] lg:text-[12.5px] font-semibold text-[#7B2D8E] hover:text-[#5A1D6A]"
                          >
                            {stat.cta}
                            <ChevronRight className="w-3.5 h-3.5 motion-safe:transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                          </Link>
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </section>
            )
          })()}

          <div className="flex flex-col lg:flex-row gap-4 lg:gap-6">
            {/* Sidebar */}
            <nav aria-label="Dashboard" className="lg:w-60 xl:w-64 flex-shrink-0">
              <div className="lg:bg-white lg:rounded-[24px] lg:border lg:border-gray-100 lg:p-2.5 lg:sticky lg:top-24">
                <p className="hidden lg:block px-3 pt-2.5 pb-3 font-serif text-[17px] font-semibold text-gray-900">
                  Your space
                </p>
                <div className="flex lg:flex-col gap-1.5 lg:gap-0.5 overflow-x-auto pb-1 lg:pb-0 -mx-3 px-3 lg:mx-0 lg:px-0 scrollbar-hide">
                  {[
                    { id: 'overview', label: 'Overview', icon: User },
                    { id: 'ai', label: 'Derma AI', icon: null, isAI: true },
                    // Bookings + Wallet + Transactions are full-page
                    // history surfaces (`/dashboard/bookings`,
                    // `/dashboard/wallet`, `/dashboard/transactions`).
                    { id: 'bookings', label: 'My Bookings', icon: Clock, href: '/dashboard/bookings' },
                    { id: 'consultations', label: 'Consultations', icon: Calendar, href: '/dashboard/consultations' },
                    { id: 'wallet', label: 'Wallet', icon: Wallet, href: '/dashboard/wallet' },
                    { id: 'transactions', label: 'Transactions', icon: Receipt, href: '/dashboard/transactions' },
                    { id: 'favorites', label: 'Saved', icon: Heart, href: '/dashboard/saved' },
                    { id: 'preferences', label: 'Preferences', icon: Sliders },
                    { id: 'support', label: 'Support', icon: Ticket, href: '/dashboard/support' },
                    { id: 'ideas', label: 'Feature Requests', icon: Lightbulb, href: '/feature-requests' },
                    { id: 'settings', label: 'Settings', icon: Settings, href: '/dashboard/settings' },
                  ].map(item => {
                    const itemClass =
                      'flex items-center gap-2.5 h-9 lg:h-10 px-3.5 lg:px-3 rounded-full lg:rounded-xl border text-[13px] lg:text-[13.5px] font-medium transition-colors whitespace-nowrap flex-shrink-0 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]/50'
                    const idle = 'border-gray-200 lg:border-transparent bg-white text-gray-600 hover:text-[#7B2D8E] hover:bg-[#FAF6FB]'
                    const active = 'border-[#7B2D8E] lg:border-[#7B2D8E]/15 bg-[#7B2D8E] lg:bg-[#FAF6FB] text-white lg:text-[#5A1D6A] font-semibold'
                    return item.href ? (
                      <Link key={item.id} href={item.href} className={`${itemClass} ${idle}`}>
                        {item.icon && <item.icon className="w-4 h-4" aria-hidden="true" />}
                        <span className="flex-1">{item.label}</span>
                        {item.id === 'support' && supportUnread > 0 && (
                          <span
                            className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-[#7B2D8E] tabular-nums"
                            aria-label={`${supportUnread} new admin ${supportUnread === 1 ? 'reply' : 'replies'}`}
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-[#7B2D8E]" aria-hidden="true" />
                            {supportUnread > 9 ? '9+' : supportUnread}
                          </span>
                        )}
                      </Link>
                    ) : (
                      <button
                        key={item.id}
                        onClick={() => setActiveTab(item.id)}
                        aria-current={activeTab === item.id ? 'page' : undefined}
                        className={`${itemClass} ${activeTab === item.id ? active : idle}`}
                      >
                        {item.isAI ? (
                          <ButterflyLogo className="w-4 h-4" />
                        ) : item.icon ? (
                          <item.icon className="w-4 h-4" aria-hidden="true" />
                        ) : null}
                        <span className="flex-1 text-left">{item.label}</span>
                      </button>
                    )
                  })}

                  <button
                    onClick={handleLogout}
                    className="flex items-center gap-2.5 h-9 lg:h-10 px-3.5 lg:px-3 rounded-full lg:rounded-xl border border-gray-200 lg:border-transparent bg-white text-[13px] lg:text-[13.5px] font-medium text-gray-500 hover:text-[#7B2D8E] hover:bg-[#FAF6FB] transition-colors whitespace-nowrap flex-shrink-0 lg:mt-2 lg:relative lg:before:absolute lg:before:-top-1 lg:before:inset-x-3 lg:before:h-px lg:before:bg-gray-100"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    Sign Out
                  </button>
                </div>
              </div>
            </nav>

            {/* Main content */}
            <div className="flex-1 min-w-0 space-y-4 lg:space-y-5">
{activeTab === 'overview' && (
  <>
  {/* Security Reminder */}
  <SecurityReminder />

  {/* Seasonal editions: birthday Glow Year, Christmas Glow story and
      the New Year wrap. Same links and gating as before, one shared
      flat lilac layout. */}
  {showBirthdayCard && celebrationLinks.birthday && (
    <CelebrationCard
      icon={Cake}
      eyebrow={`Happy Birthday, ${user?.firstName ?? ''}`}
      title="Your Glow Year recap is ready to revisit"
      body="Celebrate your self-care milestones and enjoy a complimentary birthday treat on your next visit this month."
      primary={{ href: celebrationLinks.birthday, label: 'Open Glow Year' }}
      secondary={{ href: '/booking', label: 'Book Visit' }}
    />
  )}

  {showChristmasCard && celebrationLinks.christmas && (
    <CelebrationCard
      icon={Snowflake}
      eyebrow={`Merry Christmas, ${user?.firstName ?? ''}`}
      title="Your Christmas Glow story is unwrapped"
      body="Revisit your festive spa keepsakes, treat yourself this December, or send a Dermaspace gift card."
      primary={{ href: celebrationLinks.christmas, label: 'Open Holiday Story' }}
      secondary={{ href: '/gift-cards', label: 'Gift Cards' }}
    />
  )}

  {showNewYearCard && celebrationLinks.newYear && (
    <CelebrationCard
      icon={Clock}
      eyebrow={`Happy New Year ${newYearEdition.targetYear}, ${user?.firstName ?? ''}`}
      title={`Your ${newYearEdition.recapYear} Year in Review is ready`}
      body={`Look back on every ritual and reserve your first restorative visit of ${newYearEdition.targetYear}.`}
      primary={{ href: celebrationLinks.newYear, label: `Open ${newYearEdition.targetYear} Wrap` }}
      secondary={{ href: '/booking', label: 'Book Visit' }}
    />
  )}

  {(() => {
    const isMember = !!(user?.membership?.tier && user.membership.status === 'active')
    // Members reach their wallet from the member card above, so their
    // fourth tile is My bookings; everyone else keeps Wallet.
    const actions = [
      { href: '/booking', label: 'Book a visit', hint: 'Reserve a treatment', icon: Calendar },
      isMember
        ? { href: '/dashboard/bookings', label: 'My bookings', hint: 'Your visits', icon: Clock }
        : { href: '/dashboard/wallet', label: 'Wallet', hint: 'Balance and top-ups', icon: Wallet },
      { href: '/gift-cards', label: 'Gift cards', hint: 'Send a spa moment', icon: Gift },
      {
        href: '/dashboard/support',
        label: 'Support',
        hint: supportUnread > 0
          ? `${supportUnread > 9 ? '9+' : supportUnread} new ${supportUnread === 1 ? 'reply' : 'replies'}`
          : 'We are here to help',
        icon: Ticket,
        badge: supportUnread,
      },
    ]
    return (
      <div className="grid gap-4 lg:gap-5 xl:grid-cols-5">
        {/* Quick Actions */}
        <section
          aria-labelledby="dashboard-quick-actions"
          className="xl:col-span-3 bg-white rounded-[24px] border border-gray-100 p-4 sm:p-5 lg:p-6 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 motion-safe:delay-150 motion-safe:fill-mode-both"
        >
          <div className="flex items-baseline justify-between mb-4 lg:mb-5">
            <h2 id="dashboard-quick-actions" className="font-serif text-[20px] font-semibold text-gray-900 leading-tight">
              Quick actions
            </h2>
            <span className="text-[12px] text-gray-400">One tap away</span>
          </div>
          <div className="grid grid-cols-2 gap-px rounded-2xl border border-gray-100 bg-gray-100 overflow-hidden">
            {actions.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="group relative flex flex-col items-start sm:flex-row sm:items-center gap-3 sm:gap-3.5 bg-white p-4 lg:p-5 transition-colors hover:bg-[#FAF6FB] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#7B2D8E]/40"
              >
                <span className="relative w-10 h-10 lg:w-11 lg:h-11 rounded-full border border-[#7B2D8E]/15 bg-[#FAF6FB] text-[#7B2D8E] flex items-center justify-center flex-shrink-0 transition-colors group-hover:bg-[#7B2D8E] group-hover:border-[#7B2D8E] group-hover:text-white">
                  <action.icon className="w-[18px] h-[18px]" strokeWidth={1.75} aria-hidden="true" />
                  {action.badge ? (
                    <span
                      className="absolute top-0 right-0 w-2.5 h-2.5 rounded-full bg-[#7B2D8E] border-2 border-white"
                      aria-hidden="true"
                    />
                  ) : null}
                </span>
                <span className="min-w-0 flex-1 w-full">
                  <span className="block text-[14px] font-semibold text-gray-900 leading-tight">{action.label}</span>
                  <span className={`block text-[12px] leading-snug mt-0.5 truncate ${action.badge ? 'text-[#7B2D8E] font-medium' : 'text-gray-500'}`}>
                    {action.hint}
                  </span>
                </span>
                <ArrowRight className="hidden sm:block w-4 h-4 text-gray-300 group-hover:text-[#7B2D8E] flex-shrink-0 motion-safe:transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </section>

        {/* Derma AI invite: opens the global assistant, same event as
            the Derma AI tab's "Start Chatting" button. */}
        <section
          aria-labelledby="dashboard-derma-ai"
          className="xl:col-span-2 relative isolate overflow-hidden flex flex-col justify-between gap-6 rounded-[24px] border border-[#5A1D6A] bg-[#5A1D6A] p-5 lg:p-6 text-white motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 motion-safe:delay-200 motion-safe:fill-mode-both"
        >
          <DermaspaceLineMark className="pointer-events-none absolute -right-12 -bottom-16 h-60 w-60 text-white/[0.12]" />
          <div className="relative">
            <span className="w-11 h-11 rounded-full border border-white/20 flex items-center justify-center">
              <ButterflyLogo className="w-5 h-5 text-white" />
            </span>
            <h2 id="dashboard-derma-ai" className="mt-5 font-serif text-[26px] font-semibold leading-[1.1]">
              Ask <span className="italic font-medium">Derma AI</span>
            </h2>
            <p className="text-[13px] text-white/70 mt-2 leading-relaxed max-w-xs">
              Skincare advice, treatment ideas and booking help, any time of day.
            </p>
          </div>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('openDermaAI'))}
            className="relative group inline-flex items-center justify-center gap-2 h-11 w-full sm:w-auto sm:self-start sm:px-6 rounded-2xl bg-white text-[#5A1D6A] text-[13.5px] font-semibold hover:bg-[#FAF6FB] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/60"
          >
            <MessageSquare className="w-4 h-4" aria-hidden="true" />
            Start a chat
            <ArrowRight className="w-3.5 h-3.5 motion-safe:transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
          </button>
        </section>
      </div>
    )
  })()}

  {/* Activity Feed - Requests, Notifications, Progress */}
  <ActivityFeed />

  {/* Feature Requests invite: the signed-in entry point to the
      public roadmap board. */}
  <Link
    href="/feature-requests"
    className="group flex items-center gap-4 rounded-[24px] border border-gray-100 bg-white p-4 sm:p-5 lg:px-6 hover:border-[#7B2D8E]/30 hover:bg-[#FAF6FB] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]/40"
  >
    <span className="w-11 h-11 rounded-full border border-[#7B2D8E]/15 bg-[#FAF6FB] flex items-center justify-center flex-shrink-0 transition-colors group-hover:bg-white">
      <Lightbulb className="w-[18px] h-[18px] text-[#7B2D8E]" strokeWidth={1.75} aria-hidden="true" />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block font-serif text-[17px] sm:text-[18px] font-semibold text-gray-900 leading-tight">
        Have an idea for Dermaspace?
      </span>
      <span className="block text-[12.5px] text-gray-500 leading-snug mt-1">
        Share it, upvote others, and follow it to launch.
      </span>
    </span>
    <span className="hidden sm:inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#7B2D8E] flex-shrink-0">
      Open board
    </span>
    <ArrowRight className="w-4 h-4 text-[#7B2D8E] flex-shrink-0 motion-safe:transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
  </Link>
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
                  <div className="bg-white rounded-[24px] border border-gray-100 p-4 md:p-5">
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
                  <div className="bg-white rounded-[24px] border border-gray-100 p-4 md:p-5">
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
                <div className="bg-white rounded-[24px] border border-gray-100 p-3.5 md:p-5">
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

              {activeTab === 'preferences' && (
                <div className="bg-white rounded-[24px] border border-gray-100 p-3.5 md:p-5">
                  <div className="flex items-center justify-between mb-3">
                    <h2 className="font-semibold text-gray-900 text-[14px]">Preferences</h2>
                    <button 
                      onClick={openPreferencesModal}
                      className="text-xs text-[#7B2D8E] font-medium hover:underline"
                    >
                      Edit
                    </button>
                  </div>
                  {preferences.skinType || preferences.concerns.length > 0 || preferences.preferredServices.length > 0 || preferences.preferredLocation ? (
                    <div className="space-y-4">
                      {preferences.skinType && (
                        <div>
                          <p className="text-xs text-gray-500 mb-1">Skin Type</p>
                          <span className="inline-block px-3 py-1 bg-[#7B2D8E]/10 text-[#7B2D8E] text-sm rounded-full">
                            {preferences.skinType}
                          </span>
                        </div>
                      )}
                      {preferences.concerns.length > 0 && (
                        <div>
                          <p className="text-xs text-gray-500 mb-2">Skin Concerns</p>
                          <div className="flex flex-wrap gap-2">
                            {preferences.concerns.map(concern => (
                              <span key={concern} className="px-3 py-1 bg-gray-100 text-gray-700 text-sm rounded-full">
                                {concern}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {preferences.preferredServices.length > 0 && (
                        <div>
                          <p className="text-xs text-gray-500 mb-2">Interested Services</p>
                          <div className="flex flex-wrap gap-2">
                            {preferences.preferredServices.map(service => (
                              <span key={service} className="px-3 py-1 bg-gray-100 text-gray-700 text-sm rounded-full">
                                {service}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                      {preferences.preferredLocation && (
                        <div>
                          <p className="text-xs text-gray-500 mb-1">Preferred Location</p>
                          <div className="flex items-center gap-2">
                            <MapPin className="w-4 h-4 text-[#7B2D8E]" />
                            <span className="text-sm text-gray-700">{preferences.preferredLocation}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="text-center py-10">
                      <Settings className="w-12 h-12 text-gray-300 mx-auto mb-3" />
                      <p className="text-sm text-gray-500">No preferences set</p>
                      <button 
                        onClick={openPreferencesModal}
                        className="inline-flex items-center gap-1 text-sm text-[#7B2D8E] font-medium mt-2"
                      >
                        Set preferences <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>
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
