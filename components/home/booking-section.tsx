'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/use-auth'
import {
  BookingTitle,
  WizardActions,
  WizardCard,
  useBookingLocations,
} from '@/components/booking/wizard/booking-frame'
import { LocationStep } from '@/components/booking/wizard/location-step'
import { loadBookingDraft, saveBookingDraft } from '@/components/booking/wizard/use-booking-draft'
import { visitDraft } from '@/components/previews/start-visit'
import { resolvePreferredLocationId } from '@/lib/location-pref'

export default function BookingSection() {
  const router = useRouter()
  const { locations, locationsLoading } = useBookingLocations()
  const { preferences } = useAuth()
  // Only keep the branch in state; re-read the draft on Continue.
  const [branch, setBranch] = useState<string | null>(null)
  useEffect(() => {
    const saved = loadBookingDraft()
    if (saved?.locationId) setBranch(saved.locationId)
  }, [])
  const preferred = resolvePreferredLocationId(preferences?.preferredLocation, locations)
  const selected = locations.find((loc) => loc.id === (branch ?? preferred))

  function goToServices() {
    if (!selected) return
    const draft = visitDraft(selected.id, loadBookingDraft())
    if (draft) saveBookingDraft(draft)
    router.push('/booking')
  }

  return (
    <section id="booking-section" aria-labelledby="booking-heading" className="scroll-mt-24 bg-gray-50">
      <BookingTitle as="h2" />
      <div className="mx-auto max-w-3xl px-3 pb-4 pt-3 sm:px-4 sm:pt-4">
        <WizardCard>
          <div className="mt-4">
            <LocationStep
              locations={locations}
              loading={locationsLoading}
              selectedId={selected?.id ?? null}
              preferredId={preferred}
              onSelect={setBranch}
            />
          </div>
          <WizardActions onContinue={selected ? goToServices : undefined} />
        </WizardCard>
        <div className="mt-2 flex justify-center text-sm font-semibold text-[#7B2D8E]">
          <Link href="/contact" className="inline-flex min-h-11 items-center hover:underline">
            Contact us
          </Link>
        </div>
      </div>
    </section>
  )
}
