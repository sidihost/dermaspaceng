'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, Sliders } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { useLiveTreatments } from '@/components/previews/use-live-treatments'
import { TellUsCard } from '@/components/recommendations/tell-us-card'
import { treatmentPhoto } from '@/components/recommendations/treatment-photo'
import { toCustomerPreferences, type CustomerPreferences } from '@/lib/customer-preferences'
import { describeAnswers, recommendTreatments } from '@/lib/recommend-treatments'
import { SERVICES_CATALOG, type CatalogCategory } from '@/lib/services-catalog'

/** Kept small for the account's working screen: one photograph, never repeated. */
export function DashboardPicks({
  preferences,
  catalog,
}: {
  preferences: Partial<CustomerPreferences> | null
  catalog: CatalogCategory[]
}) {
  const answers = toCustomerPreferences(preferences)
  const hasAnswers = Boolean(answers.skinType || answers.concerns.length || answers.preferredServices.length)
  if (!hasAnswers) return <TellUsCard />

  const [lead, ...more] = recommendTreatments(catalog, answers, 3)
  if (!lead) {
    return (
      <section aria-labelledby="dashboard-picks-title" className="rounded-2xl bg-derma-50 p-5 sm:p-6">
        <h2 id="dashboard-picks-title" className="text-lg font-semibold text-gray-900">Let's find your next treatment</h2>
        <p className="mt-2 text-sm leading-relaxed text-gray-600">Your answers are saved. A consultation can help you find the right fit.</p>
        <Link href="/consultation" className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-derma-600">
          Book a consultation <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
        <Link href="/dashboard/preferences" className="ml-4 inline-flex min-h-11 items-center text-sm font-medium text-derma-600 underline underline-offset-4">Edit answers</Link>
      </section>
    )
  }
  const photo = treatmentPhoto(lead.id)
  const price = (amount: number) => `From ₦${amount.toLocaleString('en-NG')}`

  return (
    <section aria-labelledby="dashboard-picks-title" className="overflow-hidden rounded-2xl bg-derma-50">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 px-5 pt-5 sm:px-6 sm:pt-6">
        <div className="max-w-lg">
          <h2 id="dashboard-picks-title" className="text-xl font-semibold tracking-tight text-gray-900 sm:text-2xl">Picked for your next visit</h2>
          <p className="mt-2 text-sm leading-relaxed text-gray-600">Chosen for {describeAnswers(answers)}.</p>
        </div>
        <Link href="/dashboard/preferences" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-derma-600 hover:text-derma-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-derma-600">
          <Sliders className="h-4 w-4" aria-hidden="true" /> Edit answers
        </Link>
      </div>

      <div className="grid gap-5 p-5 sm:p-6 xl:grid-cols-[1.15fr_1fr] xl:gap-6">
        <Link href={lead.href} className="group overflow-hidden rounded-xl bg-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-derma-600">
          <div className="relative h-44 sm:h-52">
            <Image src={photo.image} alt="" fill sizes="(min-width: 1280px) 440px, (min-width: 1024px) 65vw, 95vw" style={{ objectFit: 'cover', objectPosition: photo.position }} />
            <span className="absolute bottom-3 left-3 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-derma-800">Your best match</span>
          </div>
          <div className="p-4">
            <p className="text-xs font-medium text-derma-600">{lead.reason}</p>
            <h3 className="mt-1 text-lg font-semibold leading-snug text-gray-900 group-hover:text-derma-600">{lead.name}</h3>
            <div className="mt-3 flex items-center justify-between gap-3 text-sm">
              <span className="text-gray-600">{price(lead.priceFrom)} <span aria-hidden="true">·</span> {lead.duration}</span>
              <ArrowRight className="h-4 w-4 shrink-0 text-derma-600 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </div>
          </div>
        </Link>

        <div className="flex flex-col">
          {more.length > 0 && <h3 className="pb-2 text-sm font-semibold text-gray-900">Also chosen for you</h3>}
          {more.map((pick) => (
            <Link key={pick.id} href={pick.href} className="group flex min-h-24 items-center justify-between gap-4 border-b border-derma-200/60 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600">
              <div>
                <p className="text-xs font-medium text-derma-600">{pick.reason}</p>
                <h4 className="mt-1 text-sm font-semibold leading-relaxed text-gray-900 group-hover:text-derma-600">{pick.name}</h4>
                <p className="mt-1 text-xs leading-relaxed text-gray-600">{price(pick.priceFrom)} · {pick.duration}</p>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-derma-600 transition-transform group-hover:translate-x-1" aria-hidden="true" />
            </Link>
          ))}
          <div className="mt-auto pt-5">
            <p className="text-sm leading-relaxed text-gray-600">A little guidance before you book?</p>
            <Link href="/consultation" className="mt-1 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-derma-600 hover:text-derma-800">
              Talk to our team <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

/** Uses the same auth cache and live menu as the rest of the site.
 * Preference autosaves invalidate that cache; returning here uses fresh answers. */
export function DashboardForYou() {
  const { preferences, isLoading, isAuthenticated } = useAuth()
  const { catalog = SERVICES_CATALOG } = useLiveTreatments()
  if (isLoading || !isAuthenticated) return null
  return <DashboardPicks preferences={preferences} catalog={catalog} />
}
