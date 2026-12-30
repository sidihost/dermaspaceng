'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  X,
  ArrowRight,
  Flower2,
  Bath,
  Droplets,
  Gift,
  Heart,
  Shell,
  FileText,
  MessageCircleQuestion,
  CalendarCheck,
  User,
  Images,
  Leaf,
  Settings,
  Wallet,
  Clock,
  LogOut,
  BookOpen,
  Lightbulb,
} from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { useScrollLock } from '@/hooks/use-scroll-lock'
import { SearchSheet } from '@/components/search/search-sheet'
import { UserAvatar } from '@/components/shared/user-avatar'
import { logoutAndRedirect } from '@/lib/logout'
import { formatAccountSubtitle } from '@/lib/auth-onboarding'

interface UserData {
  firstName: string
  lastName: string
  email: string
  username?: string | null
  xUsername?: string | null
  emailIsPlaceholder?: boolean
  needsProfileCompletion?: boolean
  avatarUrl?: string | null
  role?: string | null
  gender?: 'male' | 'female' | null
}

/**
 * Mobile bottom navigation.
 *
 * Layout (left → right):
 *   Home · Services (drop-up) · Search (centre elevated) · Book · Profile
 *
 * The Profile slot swaps between:
 *   - Signed-in: a live avatar wrapped in a purple ring (matches the
 *     Gemini profile affordance the product team asked for). Tapping
 *     it opens a quick profile sheet with dashboard / wallet / settings
 *     / sign out — same surface as the header dropdown so users don't
 *     have to mentally switch between two menus.
 *   - Signed-out: a "Sign in" pill icon that routes to /signin.
 *
 * Services is a drop-up sheet (not a new page) so users can jump to
 * any category / survey / consultation without losing their scroll
 * position on the current page.
 */
export default function MobileNav() {
  // `usePathname()` can return `null` (pre-hydration, mid-transition).
  // Fall back to '' so the downstream `.startsWith()` calls don't
  // crash the whole client tree, which was white-screening the site
  // on production.
  const pathname = usePathname() ?? ''
  const router = useRouter()
  const [showSearch, setShowSearch] = useState(false)
  const [showServices, setShowServices] = useState(false)
  const [showProfile, setShowProfile] = useState(false)

  // Auth via the shared SWR-backed hook (`hooks/use-auth.ts`).
  // ----------------------------------------------------------
  // Previously this component owned its own `useState` + `useEffect`
  // + `fetch('/api/auth/me')`. With ~12 other components doing the
  // same thing, every page load fired the auth endpoint multiple
  // times — and from Lagos each call costs 200–400ms. Worse, the
  // result wasn't cached across navigations, so the user saw the
  // bottom-nav profile slot "loading" for 1–2 seconds on every page
  // change.
  //
  // useAuth() now:
  //   - reads a cached user payload from localStorage synchronously,
  //     so first paint already has firstName + avatar,
  //   - uses SWR to dedupe across components within the same tab
  //     (60s deduping window),
  //   - listens for the cross-component `user-updated` event so an
  //     avatar change in /dashboard/settings updates this slot
  //     immediately without a page refresh.
  const { user: authUser } = useAuth()

  // Adapter — keep the rest of this file's `user` references working
  // with the same shape the local UserData interface had. The hook
  // returns slightly more fields; we just narrow it down so the JSX
  // below doesn't have to change.
  const user: UserData | null = authUser
    ? {
        firstName: authUser.firstName,
        lastName: authUser.lastName,
        email: authUser.email,
        username: authUser.username ?? null,
        xUsername: authUser.xUsername ?? null,
        emailIsPlaceholder: authUser.emailIsPlaceholder,
        needsProfileCompletion: authUser.needsProfileCompletion,
        avatarUrl: authUser.avatarUrl ?? null,
        role: authUser.role ?? null,
        gender: authUser.gender ?? null,
      }
    : null

  // Lock body scroll while any of the sheets are open so the
  // content underneath doesn't "peek" on overscroll. We use the
  // shared `useScrollLock` hook (not raw `body.style.overflow =
  // 'hidden'`) because the naive approach causes two visible
  // bugs: a horizontal "shake" when the desktop scrollbar
  // disappears, and a vertical "jump back to top" on iOS Safari
  // when the page's scroll position is silently reset. The hook
  // pins the body with `position: fixed` and restores the saved
  // scrollY on unlock, the same recipe Radix UI / Material UI
  // use under the hood.
  useScrollLock(showSearch || showServices || showProfile)

  // Services drop-up sheet entries. Grouped so the CTA-critical
  // conversion links (Consult, Survey) live inside a dedicated
  // "Personal" row at the top; treatments live below it, and
  // lifestyle links (Membership, Gift Cards, Gallery) are last.
  const servicesGroups = [
    {
      title: 'For you',
      items: [
        { name: 'Free Consultation', href: '/consultation', desc: 'Talk to an expert', icon: CalendarCheck, accent: true },
        { name: 'Skin Survey', href: '/survey', desc: 'Personalize your care', icon: FileText, accent: true },
      ],
    },
    {
      title: 'Treatments',
      items: [
        { name: 'Facial Treatments', href: '/services/facial-treatments', desc: 'Glow & rejuvenation', icon: Flower2 },
        { name: 'Body Treatments', href: '/services/body-treatments', desc: 'Massages & contouring', icon: Bath },
        { name: 'Laser Tech', href: '/laser-tech', desc: 'Advanced skin tech', icon: Droplets },
        { name: 'Nail Care', href: '/services/nail-care', desc: 'Manicure & pedicure', icon: Heart },
        { name: 'Waxing', href: '/services/waxing', desc: 'Hair removal', icon: Shell },
      ],
    },
    {
      title: 'Packages & more',
      items: [
        { name: 'Packages', href: '/packages', desc: 'Bridal, couples, VIP', icon: Gift },
        { name: 'Gift Cards', href: '/gift-cards', desc: 'For someone special', icon: Gift },
        { name: 'Membership', href: '/membership', desc: 'Unlock rewards', icon: Leaf },
        { name: 'Gallery', href: '/gallery', desc: 'See our work', icon: Images },
        // Blog lives in this group so users browsing services can
        // jump to skin-care guides, before/after stories and
        // post-treatment tips without first leaving via the footer.
        // Mirrors the destination already exposed in the desktop
        // footer and the (logged-in) mobile bottom rail.
        { name: 'Blog', href: '/blog', desc: 'Tips & guides', icon: BookOpen },
        { name: 'FAQ', href: '/#faq', desc: 'Common questions', icon: MessageCircleQuestion },
      ],
    },
  ]

  const isActive = (path: string) => pathname === path
  const isPath = (prefix: string) => pathname.startsWith(prefix)

  // Hide bottom nav on auth pages, admin/staff consoles, AND the
  // maintenance / offline splashes. The maintenance page is shown
  // to logged-out visitors during a downtime window — surfacing the
  // bottom rail there would expose nav items (search, services,
  // booking, profile) the user can't actually use, which the
  // product team flagged as confusing on mobile.
  const authPages = [
    '/signin',
    '/signup',
    '/logout',
    '/forgot-password',
    '/reset-password',
    '/appeal',
    '/complete-profile',
    '/verify-email',
    '/offline',
    '/maintenance',
  ]
  const hiddenPages = [...authPages, '/admin', '/staff', '/blocked']
  const isHiddenPage = hiddenPages.some((page) => pathname.startsWith(page))
  if (isHiddenPage) return null

  // Render the bottom nav and its Sign in / Profile slot immediately
  // without waiting for `/api/auth/me` to settle over the network:
  // signed-in visitors hydrate from the localStorage cache right after
  // mount, and signed-out visitors get an instant Sign in button on
  // first paint.

  const closeAll = () => {
    setShowServices(false)
    setShowProfile(false)
  }

  const initials = user
    ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase()
    : ''

  return (
    <>
      <SearchSheet open={showSearch} onClose={() => setShowSearch(false)} signedIn={Boolean(user)} />

      {/* Services drop-up sheet */}
      {showServices && (
        <div
          className="fixed inset-0 z-[55] md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Services menu"
        >
          <div
            className="absolute inset-0 bg-black/40 animate-[derma-backdrop-in_0.2s_ease-out]"
            onClick={() => setShowServices(false)}
          />
          <div
            className="absolute left-0 right-0 bottom-0 bg-white rounded-t-3xl shadow-2xl overflow-hidden animate-[derma-sheet-up_0.28s_ease-out]"
            style={{ maxHeight: '82vh', paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            <div className="flex items-center justify-between px-5 pt-4 pb-2">
              <div className="flex items-center gap-2">
                <span className="w-1 h-5 rounded-full bg-[#7B2D8E]" aria-hidden />
                <h3 className="text-base font-semibold text-gray-900">Services</h3>
              </div>
              <button
                onClick={() => setShowServices(false)}
                className="w-9 h-9 rounded-full hover:bg-gray-100 flex items-center justify-center"
                aria-label="Close services menu"
              >
                <X className="w-5 h-5 text-gray-700" />
              </button>
            </div>
            <div className="w-10 h-1 rounded-full bg-gray-200 mx-auto mb-2" />
            <div className="overflow-y-auto pb-5" style={{ maxHeight: '72vh' }}>
              {servicesGroups.map((group) => (
                <div key={group.title} className="px-5 pt-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-2">
                    {group.title}
                  </p>
                  <div className="space-y-1.5">
                    {group.items.map((item) => {
                      const Icon = item.icon
                      const isAccent = 'accent' in item && item.accent
                      // `isNew` is opt-in on individual sheet rows
                      // (currently the Community surface). The pill
                      // matches the desktop nav + footer treatment so
                      // returning visitors get a consistent visual
                      // cue across every surface.
                      const isNew = 'isNew' in item && (item as { isNew?: boolean }).isNew
                      return (
                        <Link
                          key={item.name}
                          href={item.href}
                          onClick={() => setShowServices(false)}
                          className={`flex items-center gap-3 p-3 rounded-2xl transition-all group ${
                            isAccent
                              ? 'bg-[#7B2D8E]/5 hover:bg-[#7B2D8E]/10 ring-1 ring-[#7B2D8E]/15'
                              : 'hover:bg-gray-50'
                          }`}
                        >
                          <span
                            className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                              isAccent
                                ? 'bg-[#7B2D8E] text-white'
                                : 'bg-[#7B2D8E]/10 text-[#7B2D8E]'
                            }`}
                          >
                            <Icon className="w-5 h-5" />
                          </span>
                          <span className="flex-1 min-w-0">
                            <span className="flex items-center gap-1.5">
                              <span className="text-sm font-semibold text-gray-900 leading-tight">
                                {item.name}
                              </span>
                              {isNew && (
                                <span className="inline-flex items-center rounded-full bg-[#7B2D8E] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-white">
                                  New
                                </span>
                              )}
                            </span>
                            <span className="block text-[11px] text-gray-500 leading-snug mt-0.5">
                              {item.desc}
                            </span>
                          </span>
                          <ArrowRight className="w-4 h-4 text-gray-300 group-hover:text-[#7B2D8E] group-hover:translate-x-0.5 transition-all" />
                        </Link>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Profile drop-up sheet */}
      {showProfile && user && (
        <div
          className="fixed inset-0 z-[55] md:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Profile menu"
        >
          <div
            className="absolute inset-0 bg-black/40 animate-[derma-backdrop-in_0.2s_ease-out]"
            onClick={() => setShowProfile(false)}
          />
          <div
            className="absolute left-0 right-0 bottom-0 bg-white rounded-t-3xl shadow-2xl overflow-hidden animate-[derma-sheet-up_0.28s_ease-out]"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            <div className="w-10 h-1 rounded-full bg-gray-200 mx-auto mt-3" />
            <div className="px-5 pt-4 pb-5">
              <div className="flex items-center gap-3 mb-4">
                <div className="relative">
                  <span
                    className="absolute inset-0 rounded-full"
                    style={{
                      background:
                        'conic-gradient(from 180deg at 50% 50%, #7B2D8E, #B084D6, #7B2D8E)',
                    }}
                    aria-hidden
                  />
                  <div className="relative m-[3px] w-12 h-12 rounded-full bg-white p-[2px]">
                    <div className="w-full h-full rounded-full bg-[#7B2D8E] overflow-hidden flex items-center justify-center text-white font-semibold text-sm">
                      <UserAvatar
                        avatarUrl={user.avatarUrl}
                        firstName={user.firstName}
                        lastName={user.lastName}
                        role={user.role}
                        gender={user.gender}
                        sizePx={96}
                        priority
                        fallback={initials}
                      />
                    </div>
                  </div>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-gray-900 truncate">
                    {user.firstName} {user.lastName}
                  </p>
                  <p className="text-xs text-gray-500 truncate">{formatAccountSubtitle(user)}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1">
                {[
                  {
                    icon: User,
                    label: user.needsProfileCompletion ? 'Complete Profile' : 'Dashboard',
                    href: user.needsProfileCompletion ? '/complete-profile' : '/dashboard',
                  },
                  {
                    icon: Clock,
                    label: 'My Bookings',
                    href: user.needsProfileCompletion ? '/complete-profile' : '/dashboard?tab=appointments',
                  },
                  {
                    icon: Wallet,
                    label: 'Wallet',
                    href: user.needsProfileCompletion ? '/complete-profile' : '/dashboard/wallet',
                  },
                  { icon: Lightbulb, label: 'Feature Requests', href: '/feature-requests' },
                  {
                    icon: Settings,
                    label: 'Settings',
                    href: user.needsProfileCompletion ? '/complete-profile' : '/dashboard/settings',
                  },
                ].map(({ icon: Icon, label, href }) => (
                  <Link
                    key={label}
                    href={href}
                    onClick={() => setShowProfile(false)}
                    className="flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[#7B2D8E]/5 transition-colors"
                  >
                    <span className="w-9 h-9 rounded-xl bg-[#7B2D8E]/10 text-[#7B2D8E] flex items-center justify-center">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="text-sm font-medium text-gray-800">{label}</span>
                    <ArrowRight className="w-4 h-4 text-gray-300 ml-auto" />
                  </Link>
                ))}
              </div>

              <button
                type="button"
                onClick={async () => {
                  setShowProfile(false)
                  // Shared helper — clears the localStorage user
                  // cache before redirecting so the home page's
                  // first paint reads as signed-out instead of
                  // briefly flashing the previous user.
                  await logoutAndRedirect('/')
                }}
                className="mt-3 w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation
          Solid brand purple — no gradient, no shadow. The user wants
          a clean, flat surface in the brand color rather than the
          floating, lit-from-above feel we shipped earlier. The
          rounded top edge keeps the soft transition against page
          content without adding chrome. */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 md:hidden">
        <div
          className="bg-[#7B2D8E] rounded-t-3xl px-4 pt-3"
          style={{
            paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
          }}
        >
          <div className="flex items-end justify-around">
            {/* Home */}
            <Link
              href="/"
              aria-label="Home"
              onClick={closeAll}
              className={`flex flex-col items-center gap-1 py-1.5 px-2 rounded-xl transition-all ${
                isActive('/') ? 'bg-white/15' : ''
              }`}
            >
              <svg className={`w-5 h-5 ${isActive('/') ? 'text-white' : 'text-white/70'}`} fill={isActive('/') ? 'currentColor' : 'none'} stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={isActive('/') ? 0 : 1.5} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
              </svg>
              <span className={`text-[10px] font-medium ${isActive('/') ? 'text-white' : 'text-white/70'}`}>Home</span>
            </Link>

            {/* Services — signed-in users get the rich drop-up sheet
                with survey / consultation / packages shortcuts. Signed-out
                visitors just navigate straight to /services so they hit
                the public marketing page instead of a menu that surfaces
                auth-gated CTAs they can't complete yet. */}
            {user ? (
              <button
                type="button"
                onClick={() => { setShowProfile(false); setShowServices(true) }}
                aria-label="Open services menu"
                aria-expanded={showServices}
                className={`flex flex-col items-center gap-1 py-1.5 px-2 rounded-xl transition-all ${
                  showServices || isPath('/services') || isPath('/packages') || isPath('/laser-tech') || isPath('/survey') || isPath('/consultation') || isPath('/free-consultation')
                    ? 'bg-white/15'
                    : ''
                }`}
              >
                <Flower2 className={`w-5 h-5 ${showServices ? 'text-white' : 'text-white/70'}`} strokeWidth={showServices ? 2.25 : 1.5} />
                <span className={`text-[10px] font-medium ${showServices ? 'text-white' : 'text-white/70'}`}>Services</span>
              </button>
            ) : (
              <Link
                href="/services"
                onClick={closeAll}
                aria-label="Services"
                className={`flex flex-col items-center gap-1 py-1.5 px-2 rounded-xl transition-all ${
                  isPath('/services') || isPath('/packages') || isPath('/laser-tech')
                    ? 'bg-white/15'
                    : ''
                }`}
              >
                <Flower2 className={`w-5 h-5 ${isPath('/services') ? 'text-white' : 'text-white/70'}`} strokeWidth={isPath('/services') ? 2.25 : 1.5} />
                <span className={`text-[10px] font-medium ${isPath('/services') ? 'text-white' : 'text-white/70'}`}>Services</span>
              </Link>
            )}

            {/* Search (centre elevated) */}
            <button
              type="button"
              onClick={() => { closeAll(); setShowSearch(true) }}
              aria-label="Search"
              className="flex flex-col items-center gap-1 -mt-5"
            >
              <div className="w-12 h-12 rounded-full bg-white shadow-lg flex items-center justify-center">
                <svg className="w-5 h-5 text-[#7B2D8E]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <span className="text-[10px] font-medium text-white/70">Search</span>
            </button>

            {/* Book */}
            <Link
              href="/booking"
              aria-label="Book appointment"
              onClick={closeAll}
              className={`flex flex-col items-center gap-1 py-1.5 px-2 rounded-xl transition-all ${
                isActive('/booking') ? 'bg-white/15' : ''
              }`}
            >
              <svg className={`w-5 h-5 ${isActive('/booking') ? 'text-white' : 'text-white/70'}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={isActive('/booking') ? 0 : 1.5}>
                {isActive('/booking') ? (
                  <>
                    <rect x="3" y="4" width="18" height="18" rx="2" fill="currentColor" />
                    <path d="M8 2v4M16 2v4" stroke="white" strokeWidth="2" strokeLinecap="round" />
                    <path d="M9 13l2 2 4-4" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </>
                ) : (
                  <>
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <path d="M8 2v4M16 2v4M3 10h18" />
                    <path d="M9 15l2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
                  </>
                )}
              </svg>
              <span className={`text-[10px] font-medium ${isActive('/booking') ? 'text-white' : 'text-white/70'}`}>Book</span>
            </Link>

            {/* Profile slot — two clean server-hydrated states:
                • signed in → avatar with brand-purple ring.
                • signed out → Sign in glyph immediately (never flashes "Profile"). */}
            {user ? (
              <button
                type="button"
                onClick={() => { setShowServices(false); setShowProfile(true) }}
                aria-label="Open profile menu"
                aria-expanded={showProfile}
                className="flex flex-col items-center gap-1 py-1 px-2"
              >
                <span
                  className="relative w-7 h-7 rounded-full p-[2px] flex items-center justify-center"
                  style={{
                    background:
                      'conic-gradient(from 180deg at 50% 50%, #FFFFFF 0deg, #F3D6FF 90deg, #FFFFFF 180deg, #D9A7F2 270deg, #FFFFFF 360deg)',
                  }}
                >
                  <span className="w-full h-full rounded-full bg-[#7B2D8E] overflow-hidden flex items-center justify-center text-[10px] font-bold text-white">
                    <UserAvatar
                      avatarUrl={user.avatarUrl}
                      firstName={user.firstName}
                      lastName={user.lastName}
                      role={user.role}
                      gender={user.gender}
                      sizePx={56}
                      priority
                      fallback={initials}
                    />
                  </span>
                </span>
                <span className="text-[10px] font-medium text-white/70">Profile</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => { closeAll(); router.push('/signin') }}
                aria-label="Sign in"
                className="flex flex-col items-center gap-1 py-1.5 px-2 rounded-xl transition-all"
              >
                <div className="w-7 h-7 rounded-full border-2 border-white/60 flex items-center justify-center">
                  <User className="w-4 h-4 text-white/80" />
                </div>
                <span className="text-[10px] font-medium text-white/70">Sign in</span>
              </button>
            )}
          </div>
        </div>
      </nav>
    </>
  )
}
