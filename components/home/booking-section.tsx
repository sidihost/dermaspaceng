'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, CalendarDays, Check, Clock3, MapPin } from 'lucide-react'
import { BookingTitle, BookingVersion, useBookingLocations } from '@/components/booking/wizard/booking-frame'
import { loadBookingDraft, saveBookingDraft } from '@/components/booking/wizard/use-booking-draft'
import { SERVICES_CATALOG } from '@/lib/services-catalog'
import { naira } from '@/components/previews/preview-data'
import { treatmentDraft } from '@/components/previews/start-treatment'
import { useLiveTreatments } from '@/components/previews/use-live-treatments'
import { exampleTreatments } from './booking-preview-data'

const focus =
  'outline-none has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#7B2D8E] has-[:focus-visible]:ring-offset-2'

/**
 * The start of a real booking: pick a treatment, pick a branch, and /booking
 * opens on choosing a time with both already in place. Nothing is submitted
 * or reserved here.
 */
export default function BookingSection() {
  const { locations } = useBookingLocations()
  const { catalog } = useLiveTreatments()
  const [branchId, setBranchId] = useState<string | null>(null)
  const [treatmentId, setTreatmentId] = useState<string | null>(null)

  const branch = locations.find((l) => l.id === branchId) ?? locations[0]
  const treatments = exampleTreatments(catalog ?? SERVICES_CATALOG, branch?.id ?? '')
  const picked = treatments.find((t) => t.treatmentId === treatmentId) ?? treatments[0]

  const carryOver = () => {
    if (!branch || !picked) return
    const { image: _image, ...choice } = picked
    const draft = treatmentDraft(branch.id, choice, loadBookingDraft())
    if (draft) saveBookingDraft(draft)
  }

  return (
    <section id="booking-section" aria-labelledby="booking-heading" className="scroll-mt-24 bg-gray-50">
      <BookingTitle as="h2" />
      <div className="mx-auto max-w-3xl px-3 pb-4 pt-3 sm:px-4 sm:pt-4">
        <div className="overflow-hidden rounded-2xl border border-[#E4D3EC] bg-white sm:rounded-3xl md:grid md:grid-cols-[5fr_6fr]">
          {picked && (
            <div className="relative bg-[#EBDCF2] md:min-h-[430px]">
              <div className="relative aspect-[16/9] md:absolute md:inset-0 md:aspect-auto">
              {picked.image && (
                <Image
                  key={picked.image}
                  src={picked.image}
                  alt=""
                  fill
                  quality={90}
                  sizes="(max-width: 768px) 100vw, 360px"
                  className="object-cover object-bottom md:object-center"
                />
              )}
              </div>
              <div aria-live="polite" className="relative bg-[#F7F1FA] px-4 py-3 md:absolute md:inset-x-3 md:bottom-3 md:rounded-xl md:bg-white">
                <p className="text-sm font-semibold leading-snug text-gray-900">{picked.treatmentName}</p>
                <p className="mt-1 flex items-center justify-between gap-3 text-xs text-gray-600">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <Clock3 className="size-3.5 shrink-0 text-[#7B2D8E]" aria-hidden />
                    {picked.duration} min{picked.variantLabel ? `, ${picked.variantLabel}` : ''}
                  </span>
                  <span className="shrink-0 text-sm font-bold tabular-nums text-[#7B2D8E]">
                    {naira(picked.priceKobo / 100)}
                  </span>
                </p>
              </div>
            </div>
          )}

          <div className="min-w-0 p-4 sm:p-5">
            <fieldset>
              <legend className="text-base font-semibold tracking-tight text-gray-900">What would you like?</legend>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {treatments.map((t) => {
                  const on = t.treatmentId === picked?.treatmentId
                  return (
                    <label key={t.treatmentId} className={`cursor-pointer rounded-xl ${focus}`}>
                      <input
                        type="radio"
                        name="home-treatment"
                        checked={on}
                        onChange={() => setTreatmentId(t.treatmentId)}
                        className="sr-only"
                      />
                      <span className={`relative block aspect-[4/3] overflow-hidden rounded-xl border-[3px] bg-[#EBDCF2] transition-colors ${on ? 'border-[#7B2D8E]' : 'border-white'}`}>
                        {t.image && <Image src={t.image} alt="" fill sizes="130px" className="object-cover" />}
                        {on && (
                          <span className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-[#7B2D8E] text-white">
                            <Check className="size-3" strokeWidth={3} aria-hidden />
                          </span>
                        )}
                      </span>
                      <span className={`mt-1.5 block text-balance px-0.5 text-center text-xs leading-snug ${on ? 'font-semibold text-[#7B2D8E]' : 'font-medium text-gray-700'}`}>
                        {t.categoryName}
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            {locations.length > 0 && (
              <fieldset className="mt-5">
                <legend className="text-base font-semibold tracking-tight text-gray-900">Where?</legend>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {locations.map((l) => {
                    const on = l.id === branch?.id
                    return (
                      <label
                        key={l.id}
                        className={`flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 text-center text-[13px] font-semibold leading-tight transition-colors ${focus} ${on ? 'bg-[#7B2D8E] text-white' : 'bg-[#F7F1FA] text-[#5A1D6A] hover:bg-[#EBDCF2]'}`}
                      >
                        <input type="radio" name="home-branch" checked={on} onChange={() => setBranchId(l.id)} className="sr-only" />
                        <MapPin className="size-4 shrink-0" aria-hidden />
                        {l.name}
                      </label>
                    )
                  })}
                </div>
                {branch?.address && <p className="mt-2 text-xs leading-relaxed text-gray-600">{branch.address}</p>}
              </fieldset>
            )}

            <Link
              href="/booking"
              onClick={carryOver}
              className="mt-5 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#7B2D8E] px-4 text-sm font-semibold text-white outline-none transition-colors hover:bg-[#5A1D6A] focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2"
            >
              <CalendarDays className="size-4" aria-hidden />
              Choose a day and time
              <ArrowRight className="size-4" aria-hidden />
            </Link>
            <p className="mt-2.5 text-balance text-center text-xs leading-relaxed text-gray-600">
              You can add more treatments there. You pay only after you review.
            </p>
          </div>
        </div>
        <BookingVersion />
      </div>
    </section>
  )
}
