'use client'

import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { useLiveTreatments } from '@/components/previews/use-live-treatments'
import { toCustomerPreferences, type CustomerPreferences } from '@/lib/customer-preferences'
import { describeAnswers, recommendTreatments } from '@/lib/recommend-treatments'
import { SERVICES_CATALOG } from '@/lib/services-catalog'
import { TreatmentShowcase } from './treatment-showcase'
import { treatmentPhoto } from './treatment-photo'

/** True once the customer has told us something a treatment can be picked from. */
export function canPickFor(preferences: Partial<CustomerPreferences> | null | undefined): boolean {
  const p = toCustomerPreferences(preferences)
  return Boolean(p.skinType || p.concerns.length || p.preferredServices.length)
}

/** Real treatments at today's prices, each with the answer that picked it. */
export function PicksForYou({ preferences, className = '' }: { preferences: Partial<CustomerPreferences>; className?: string }) {
  const { catalog = SERVICES_CATALOG } = useLiveTreatments()
  const answers = toCustomerPreferences(preferences)
  const picks = recommendTreatments(catalog, answers)
  if (picks.length === 0) return null

  return (
    <section aria-labelledby="picks-for-you" className={`bg-derma-50 py-10 md:py-14 ${className}`}>
      <div className="mx-auto max-w-7xl px-4">
        <div className="mb-5 md:mb-7">
          <h2 id="picks-for-you" className="text-2xl font-bold leading-tight tracking-tight text-gray-900 md:text-3xl">
            Recommended <span className="text-derma-600">for you</span>
          </h2>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-gray-600">
            Chosen for {describeAnswers(answers)}.{' '}
            <Link
              href="/dashboard/preferences"
              className="-my-3 inline-block whitespace-nowrap py-3 font-semibold text-derma-600 hover:underline"
            >
              Change my answers
            </Link>
          </p>
        </div>
        <TreatmentShowcase
          label="More treatments recommended for you"
          leadLabel="Your best match"
          items={picks.map((pick) => ({
            id: pick.id,
            href: pick.href,
            ...treatmentPhoto(pick.id),
            title: pick.name,
            note: pick.reason,
            detail: `From ₦${pick.priceFrom.toLocaleString('en-NG')} · ${pick.duration}`,
          }))}
        />
        <Link
          href="/consultation"
          className="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-derma-600 hover:underline"
        >
          Not sure? Book a consultation
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}
