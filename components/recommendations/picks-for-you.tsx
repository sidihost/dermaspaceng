'use client'

import Link from 'next/link'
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
  const usedPhotos = new Set<string>()
  if (picks.length === 0) return null

  return (
    <TreatmentShowcase
      headingId="picks-for-you"
      heading={<>Recommended <span className="text-derma-600">for you</span></>}
      className={className}
      intro={
        <>
          Chosen for {describeAnswers(answers)}.{' '}
          <Link
            href="/dashboard/preferences"
            className="-my-3 inline-block whitespace-nowrap py-3 font-semibold text-derma-700 underline decoration-derma-300 underline-offset-4 hover:decoration-derma-700"
          >
            Change my answers
          </Link>
        </>
      }
      action={{ label: 'Not sure? Book a consultation', href: '/consultation' }}
      listLabel="More treatments recommended for you"
      leadLabel="Your best match"
      items={picks.map((pick) => ({
        id: pick.id,
        href: pick.href,
        ...treatmentPhoto(pick.id, usedPhotos),
        title: pick.name,
        note: pick.reason,
        detail: `From ₦${pick.priceFrom.toLocaleString('en-NG')} · ${pick.duration}`,
      }))}
    />
  )
}
