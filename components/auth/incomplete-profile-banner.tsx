'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { logoutAndRedirect } from '@/lib/logout'

const EXCLUDED_PREFIXES = [
  '/complete-profile',
  '/signin',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/appeal',
  '/verify-email',
  '/logout',
  '/offline',
  '/maintenance',
  '/blocked',
  '/terms',
  '/privacy',
  '/derma-ai-terms',
  '/legal',
  '/admin',
  '/staff',
]

/**
 * Sticky top reminder shown on public pages when a customer who signed up
 * via a social provider (X, Google, or Microsoft) navigated away or closed
 * their tab before completing `/complete-profile`. A pale plum card with a
 * photo, so it stands apart from the solid purple strips around it.
 */
export function IncompleteProfileBanner() {
  const { user, isLoading } = useAuth()
  const pathname = usePathname() ?? ''

  if (isLoading || !user || !user.needsProfileCompletion) {
    return null
  }

  if (EXCLUDED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return null
  }

  return (
    <div data-replay-block="" role="region" aria-label="Complete your profile" className="bg-white px-3 py-2 sm:px-4">
      <div className="mx-auto flex max-w-7xl items-stretch rounded-2xl bg-derma-100 p-1.5">
        <div className="relative w-16 shrink-0 overflow-hidden rounded-xl">
          <Image
            src="/images/client-3.jpg"
            alt=""
            fill
            sizes="64px"
            quality={90}
            className="object-cover object-[52%_22%]"
          />
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center gap-2 py-1.5 pl-3 pr-1.5 sm:pl-4 sm:pr-2.5 md:flex-row md:items-center md:justify-between md:gap-4 md:py-3">
          <p className="max-w-[34rem] text-pretty lg:max-w-none text-xs font-medium text-derma-950 sm:text-sm">
            Finish setting up your Dermaspace profile to unlock your dashboard and bookings.
          </p>
          <div className="flex shrink-0 flex-wrap items-center gap-x-1 md:gap-x-3">
            <button
              type="button"
              onClick={() => logoutAndRedirect('/')}
              className="order-2 rounded-lg px-2 py-1.5 text-xs font-medium text-derma-800 underline underline-offset-2 hover:text-derma-950 focus-visible:outline-2 focus-visible:outline-derma-600 md:order-1"
            >
              Sign out
            </button>
            <Link
              href="/complete-profile"
              className="order-1 inline-flex items-center gap-1.5 rounded-lg bg-[#7B2D8E] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600 md:order-2"
            >
              Complete profile
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
