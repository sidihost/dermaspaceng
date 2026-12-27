'use client'

import type { ReactNode, Ref } from 'react'
import useSWR from 'swr'
import { ArrowLeft, ArrowRight, CalendarDays } from 'lucide-react'
import type { WizardLocation } from './types'
import { APP_VERSION } from '@/lib/app-version'
import {
  latticePattern,
  Rosette,
  scallopEdge,
} from '@/components/membership/membership-ornaments'

import { WizardProgress } from './progress'

export const ALL_STEPS = [
  { key: 'location', label: 'Location' },
  { key: 'services', label: 'Services' },
  { key: 'datetime', label: 'Date & Time' },
  { key: 'review', label: 'Review' },
] as const

// The homepage is the first step of the same wizard, not a second catalogue.
export function useBookingLocations() {
  const { data: locationsData, isLoading: locationsLoading } = useSWR<{
    locations: WizardLocation[]
  }>('/api/bookings/locations', (url: string) => fetch(url).then((r) => r.json()), {
    revalidateOnFocus: true,
    revalidateOnReconnect: true,
  })
  const locations = locationsData?.locations ?? []
  return { locations, locationsLoading }
}

export function BookingTitle({ as: Title = 'h1' }: { as?: 'h1' | 'h2' }) {
  const titleId = Title === 'h1' ? 'booking-hero-title' : 'booking-heading'
  return (
    <section
      className="relative overflow-hidden bg-[#7B2D8E] text-white"
      style={latticePattern('#FFFFFF', 0.16, 24)}
      aria-labelledby={titleId}
    >
      <Rosette
        opacity={0.3}
        className="pointer-events-none absolute -left-16 top-1/2 h-32 w-32 -translate-y-1/2 sm:left-[6%] sm:h-40 sm:w-40"
      />
      <Rosette
        opacity={0.3}
        className="pointer-events-none absolute -right-16 top-1/2 h-32 w-32 -translate-y-1/2 sm:right-[6%] sm:h-40 sm:w-40"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-white/15"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1.5"
        style={scallopEdge('#F9FAFB', 12)}
      />
      <div className="relative mx-auto flex max-w-3xl items-center justify-center gap-2 px-4 py-2.5 sm:gap-2.5 sm:py-3">
        <span aria-hidden className="h-px w-5 bg-white/40 sm:w-16" />
        <span aria-hidden className="h-1.5 w-1.5 rotate-45 bg-white/70" />
        {/* Glyph disc — solid white with a purple glyph so it reads
            as a seal. Same 20px size, so the bar height never
            changes. */}
        <span
          aria-hidden
          className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-white text-[#7B2D8E] ring-1 ring-white/40 ring-offset-1 ring-offset-[#7B2D8E]"
        >
          <CalendarDays
            aria-hidden
            className="h-3 w-3"
            strokeWidth={2.5}
          />
        </span>
        <Title
          id={titleId}
          className="text-[15px] font-semibold leading-tight tracking-[0.02em] text-balance sm:text-base"
        >
          Book an appointment
        </Title>
        <span aria-hidden className="h-1.5 w-1.5 rotate-45 bg-white/70" />
        <span aria-hidden className="h-px w-5 bg-white/40 sm:w-16" />
      </div>
    </section>
  )
}

export function WizardCard({
  cardRef,
  steps = ALL_STEPS,
  current = 0,
  children,
}: {
  cardRef?: Ref<HTMLDivElement>
  steps?: readonly { key: string; label: string }[]
  current?: number
  children: ReactNode
}) {
  return (
    <div
      ref={cardRef}
      className="scroll-mt-20 rounded-2xl border border-gray-100 bg-white p-3 sm:rounded-3xl sm:p-5 lg:scroll-mt-28"
    >
      <WizardProgress steps={steps} current={current} />
      {children}
    </div>
  )
}

export function WizardActions({
  onBack,
  onContinue,
  showContinue = true,
  children,
}: {
  onBack?: () => void
  onContinue?: () => void
  showContinue?: boolean
  children?: ReactNode
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onBack}
        disabled={!onBack}
        className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-40"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </button>
      <span className="ml-auto" />
      {showContinue && (
        <button
          type="button"
          onClick={onContinue}
          disabled={!onContinue}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#7B2D8E] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#5A1D6A] disabled:opacity-40"
        >
          Continue
          <ArrowRight className="h-4 w-4" />
        </button>
      )}
      {children}
    </div>
  )
}

export function BookingVersion() {
  return <p className="mt-3 text-center text-xs text-gray-500">v{APP_VERSION}</p>
}
