'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { useLiveTreatments } from '@/components/previews/use-live-treatments'
import { canPickFor } from '@/components/recommendations/picks-for-you'
import { treatmentPhoto } from '@/components/recommendations/treatment-photo'
import { toCustomerPreferences, type CustomerPreferences } from '@/lib/customer-preferences'
import { describeAnswers, recommendTreatments, type TreatmentPick } from '@/lib/recommend-treatments'
import { SERVICES_CATALOG } from '@/lib/services-catalog'

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-derma-600'
const detail = (pick: TreatmentPick) => `From ₦${pick.priceFrom.toLocaleString('en-NG')} · ${pick.duration}`

/** The homepage's recommendations in a size that suits the account page, with the same wording. */
export function DashboardPicks({ preferences }: { preferences: Partial<CustomerPreferences> }) {
  const { catalog = SERVICES_CATALOG } = useLiveTreatments()
  if (!canPickFor(preferences)) return null

  const answers = toCustomerPreferences(preferences)
  const picks = recommendTreatments(catalog, answers, 3)
  if (picks.length === 0) return null

  const [lead, ...more] = picks
  const photos = picks.map((pick) => treatmentPhoto(pick.id))
  // Several treatments can share a photo. Then only the first one shows it.
  const everyPhotoDiffers = new Set(photos.map((photo) => photo.image)).size === picks.length

  return (
    <section aria-labelledby="dashboard-picks-title" className="rounded-3xl bg-derma-50 p-4 sm:p-6">
      <h2 id="dashboard-picks-title" className="font-serif text-[1.7rem] font-medium leading-tight tracking-[-0.01em] text-gray-900 lg:text-[2rem]">
        Recommended for you
      </h2>
      <p className="mt-1 text-sm leading-relaxed text-gray-600">
        Chosen for {describeAnswers(answers)}.{' '}
        <Link
          href="/dashboard/preferences"
          className={`-my-3 inline-block whitespace-nowrap py-3 font-semibold text-derma-600 underline decoration-derma-300 underline-offset-4 hover:decoration-derma-600 ${FOCUS}`}
        >
          Change my answers
        </Link>
      </p>

      <div className={`mt-4 grid gap-3 sm:mt-5 lg:gap-4 ${more.length > 0 ? 'xl:grid-cols-[1.2fr_1fr]' : ''}`}>
        <Link
          href={lead.href}
          className={`group relative block h-[320px] overflow-hidden rounded-[4.5rem_1.5rem_1.5rem_1.5rem] bg-derma-200 sm:h-[400px] ${FOCUS}`}
        >
          <Image
            src={photos[0].image}
            alt=""
            fill
            quality={90}
            sizes="(min-width: 1280px) 520px, (min-width: 1024px) 70vw, 95vw"
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03] motion-reduce:transform-none motion-reduce:transition-none"
            style={{ objectPosition: photos[0].position }}
          />
          <span className="absolute inset-x-2.5 bottom-2.5 flex items-end gap-3 rounded-2xl bg-white p-4">
            <span className="min-w-0 flex-1">
              <span className="block text-[13px] font-semibold text-derma-600">Your best match</span>
              <span className="mt-0.5 block text-balance text-lg font-semibold leading-snug text-gray-900">{lead.name}</span>
              <span className="mt-0.5 block text-[13px] leading-snug text-gray-600">{lead.reason}</span>
              <span className="mt-1 block text-[13px] font-semibold tabular-nums text-gray-900">{detail(lead)}</span>
            </span>
            <span className="flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-derma-600 text-white transition-colors group-hover:bg-derma-800">
              <ArrowRight className="size-[18px]" aria-hidden="true" />
            </span>
          </span>
        </Link>

        {more.length > 0 && (
          <ul aria-label="More treatments recommended for you" className="grid gap-3 lg:gap-4 xl:auto-rows-fr">
            {more.map((pick, i) => (
              <li key={pick.id}>
                <Link href={pick.href} className={`group flex h-full items-stretch gap-3 rounded-3xl bg-white sm:gap-4 p-2.5 pr-3.5 transition-colors hover:bg-derma-100 ${FOCUS}`}>
                  {everyPhotoDiffers && (
                    <span className="relative min-h-24 w-20 flex-shrink-0 overflow-hidden rounded-[2rem_0.9rem_0.9rem_0.9rem] bg-derma-200 sm:w-32 xl:w-36">
                      <Image
                        src={photos[i + 1].image}
                        alt=""
                        fill
                        quality={90}
                        sizes="144px"
                        className="object-cover"
                        style={{ objectPosition: photos[i + 1].position }}
                      />
                    </span>
                  )}
                  <span className={`min-w-0 flex-1 self-center py-1.5 ${everyPhotoDiffers ? '' : 'pl-3'}`}>
                    <span className="block text-balance text-[15px] font-semibold leading-snug text-gray-900">{pick.name}</span>
                    <span className="mt-0.5 block text-[13px] leading-snug text-gray-600">{pick.reason}</span>
                    <span className="mt-1 block text-[13px] font-semibold tabular-nums text-gray-900">{detail(pick)}</span>
                  </span>
                  <ArrowRight className="size-[18px] flex-shrink-0 self-center text-derma-600 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Link
        href="/consultation"
        className={`mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-derma-600 underline decoration-derma-300 underline-offset-[6px] hover:decoration-derma-600 sm:mt-3 ${FOCUS}`}
      >
        Not sure? Book a consultation
        <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </section>
  )
}
