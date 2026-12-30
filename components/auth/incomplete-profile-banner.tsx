'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { BrandButterfly } from '@/components/shared/brand-butterfly'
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
    <div role="region" aria-label="Complete your profile" className="bg-white px-3 py-3 sm:px-4">
      <div className="relative mx-auto flex max-w-7xl items-stretch overflow-hidden rounded-[2.75rem_1.25rem_1.25rem_1.25rem] bg-derma-100">
        <BrandButterfly className="pointer-events-none absolute -bottom-20 right-[22rem] hidden h-56 w-56 text-derma-200 lg:block" />
        <div className="relative w-[86px] shrink-0 overflow-hidden rounded-br-[2.75rem] sm:w-[132px] md:rounded-br-[3.5rem]">
          <Image
            src="/images/client-3.jpg"
            alt=""
            fill
            sizes="264px"
            quality={90}
            className="object-cover object-[52%_22%]"
          />
        </div>
        <div className="relative flex min-w-0 flex-1 flex-col justify-center gap-2.5 px-3.5 py-3 sm:px-6 md:flex-row md:items-center md:justify-between md:gap-8 md:py-5">
          <p className="max-w-[34rem] text-pretty text-sm font-semibold leading-snug text-derma-950 sm:text-base md:text-lg">
            Finish setting up your Dermaspace profile to unlock your dashboard and bookings.
          </p>
          <div className="flex shrink-0 flex-wrap items-center gap-x-1 md:gap-x-3">
            <button
              type="button"
              onClick={() => logoutAndRedirect('/')}
              className="order-2 h-11 rounded-xl px-2 text-sm font-medium text-derma-800 underline decoration-derma-400 underline-offset-4 hover:decoration-derma-800 focus-visible:outline-2 focus-visible:outline-derma-600 md:order-1"
            >
              Sign out
            </button>
            <Link
              href="/complete-profile"
              className="order-1 inline-flex h-11 items-center gap-2 rounded-2xl bg-[#7B2D8E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600 md:order-2 md:h-12 md:px-6 md:text-[15px]"
            >
              Complete profile
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
