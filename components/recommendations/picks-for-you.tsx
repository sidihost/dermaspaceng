'use client'

import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { useLiveTreatments } from '@/components/previews/use-live-treatments'
import { toCustomerPreferences, type CustomerPreferences } from '@/lib/customer-preferences'
import { getRecommendationsEyebrow } from '@/lib/recommendations-label'
import { recommendTreatments } from '@/lib/recommend-treatments'
import { SERVICES_CATALOG } from '@/lib/services-catalog'
import { SKIN_ADVICE } from '@/lib/skin-tips'
import { CardRail, PhotoCard } from './photo-card'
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
  const advice = SKIN_ADVICE[answers.skinType]

  return (
    <section aria-labelledby="picks-for-you" className={`bg-white py-8 md:py-12 ${className}`}>
      <div className="mx-auto max-w-7xl px-4">
        <div className="mb-4 flex items-start justify-between gap-4 md:mb-6">
          <div>
            <h2 id="picks-for-you" className="text-2xl font-bold leading-tight tracking-tight text-gray-900 md:text-3xl">
              {getRecommendationsEyebrow(true)}
            </h2>
            {advice && <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-gray-600">{advice}</p>}
          </div>
          <Link
            href="/dashboard/preferences"
            className="-mt-1 inline-flex min-h-11 flex-shrink-0 items-center text-sm font-semibold text-derma-600 hover:underline"
          >
            Change
            <span className="sr-only"> your answers</span>
          </Link>
        </div>
        <CardRail label="Treatments picked for you">
          {picks.map((pick) => (
            <PhotoCard
              key={pick.id}
              href={pick.href}
              {...treatmentPhoto(pick.id)}
              title={pick.name}
              note={pick.reason}
              detail={`From ₦${pick.priceFrom.toLocaleString('en-NG')} · ${pick.duration}`}
            />
          ))}
        </CardRail>
        <Link
          href="/consultation"
          className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-derma-600 hover:underline"
        >
          Not sure? Book a consultation
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}
