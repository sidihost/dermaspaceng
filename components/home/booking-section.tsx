'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, CalendarDays, Check, Clock3, MapPin } from 'lucide-react'
import { AppointmentTicket } from '@/components/booking/appointment-ticket'
import { BookingTitle, BookingVersion, useBookingLocations } from '@/components/booking/wizard/booking-frame'
import { SERVICES_CATALOG } from '@/lib/services-catalog'
import { naira, nextOpenDays } from '@/components/previews/preview-data'
import { useLiveTreatments } from '@/components/previews/use-live-treatments'
import { exampleTimes, exampleTreatments } from './booking-preview-data'

const STEPS = ['Branch', 'Treatment', 'Date & time', 'Review'] as const
const TITLES = ['Find your space.', 'Make time for yourself.', 'A day that suits you.', 'Your visit, at a glance.']
const choiceClass = 'min-h-11 rounded-xl px-3 py-2 text-sm text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--derma-purple)]'

/** A tour, not a second checkout. All selections stay in this component:
 * no customer details, draft storage, availability queries or booking writes. */
export default function BookingSection() {
  const { locations, locationsLoading } = useBookingLocations()
  const { catalog } = useLiveTreatments()
  const [step, setStep] = useState(3)
  const [branchId, setBranchId] = useState<string | null>(null)
  const [treatmentId, setTreatmentId] = useState<string | null>(null)
  const [dayIndex, setDayIndex] = useState(0)
  const [timeIndex, setTimeIndex] = useState(0)
  const [now, setNow] = useState<Date | null>(null)
  useEffect(() => { setNow(new Date()) }, [])

  const branch = locations.find((location) => location.id === branchId) ?? locations[0]
  const treatments = branch ? exampleTreatments(catalog ?? SERVICES_CATALOG, branch.id) : []
  const treatment = treatments.find((item) => `${item.categoryId}:${item.treatmentId}` === treatmentId) ?? treatments[0]
  const days = now && branch?.open_days.length ? nextOpenDays(now, 3, branch.open_days) : []
  const day = days[dayIndex] ?? days[0]
  const times = branch && treatment ? exampleTimes(branch.opens_at, branch.closes_at, treatment.duration) : []
  const time = times[timeIndex] ?? times[0]
  const ready = Boolean(branch && (step === 0 || (treatment && (step === 1 || (day && time)))))
  const details = [branch?.name, treatment?.treatmentName, day && time ? `${day.short} ${day.day} ${day.month} · ${time}` : null, treatment ? naira(treatment.priceKobo / 100) : null]

  return (
    <section id="booking-section" aria-labelledby="booking-heading" className="scroll-mt-24 bg-gray-50">
      <BookingTitle as="h2" />
      <div className="mx-auto max-w-3xl px-3 pb-4 pt-3 sm:px-4 sm:pt-4">
        <div className="overflow-hidden rounded-2xl bg-white sm:rounded-3xl">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 pb-3 pt-4 sm:px-5">
            <p className="flex items-center gap-2 text-xs font-semibold text-[var(--derma-purple)]">
              <span aria-hidden className="size-1.5 rounded-full bg-current" />
              Treatment booking preview
            </p>
            <p className="text-xs text-gray-500">Just an example. Nothing is reserved.</p>
          </div>

          <div className="grid sm:grid-cols-[180px_minmax(0,1fr)]">
            <nav aria-label="Explore the booking preview" className="bg-[var(--derma-purple)]/5 p-2 sm:p-3">
              <ol className="grid grid-cols-4 gap-1 sm:grid-cols-1 sm:gap-2">
                {STEPS.map((label, index) => (
                  <li key={label} className="min-w-0">
                    <button
                      type="button"
                      aria-current={step === index ? 'step' : undefined}
                      onClick={() => setStep(index)}
                      className={`flex min-h-14 w-full flex-col items-center gap-1 rounded-xl px-1 py-2 text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--derma-purple)] sm:min-h-20 sm:flex-row sm:gap-2 sm:px-2 sm:text-left ${step === index ? 'bg-[var(--derma-purple)] text-white' : 'text-gray-600 hover:bg-white'}`}
                    >
                      <span aria-hidden className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${step === index ? 'bg-white/20' : 'bg-white text-[var(--derma-purple)]'}`}>
                        {index + 1}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[11px] font-semibold sm:text-xs">{label}</span>
                        <span className={`mt-1 hidden text-xs leading-snug sm:line-clamp-2 ${step === index ? 'text-white/90' : 'text-gray-500'}`}>{details[index] ?? 'Explore'}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>

            <div className="min-w-0 p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h3 className="text-base font-semibold tracking-tight text-gray-900 sm:text-lg" aria-live="polite">{TITLES[step]}</h3>
                <span className="shrink-0 text-xs tabular-nums text-gray-500">{step + 1} / 4</span>
              </div>

              {locationsLoading || !now ? (
                <p role="status" className="py-12 text-center text-sm text-gray-500">Preparing your preview…</p>
              ) : !ready ? (
                <p className="py-8 text-sm leading-relaxed text-gray-600">Explore our treatments and locations while we prepare the booking preview. For an appointment, please contact your preferred branch.</p>
              ) : (
                <>
                  {step === 0 && (
                    <div className="space-y-2">
                      <p className="mb-3 text-xs text-gray-500">Choose where your example visit begins.</p>
                      {locations.map((location) => (
                        <button key={location.id} type="button" aria-pressed={branch.id === location.id}
                          onClick={() => { setBranchId(location.id); setTreatmentId(null); setDayIndex(0); setTimeIndex(0) }}
                          className={`${choiceClass} flex w-full items-center gap-3 ${branch.id === location.id ? 'bg-[var(--derma-purple)]/10 text-[var(--derma-purple-dark)]' : 'bg-gray-50 text-gray-700 hover:bg-gray-100'}`}>
                          <MapPin className="size-5 shrink-0" aria-hidden />
                          <span className="min-w-0 flex-1"><span className="block font-semibold">{location.name}</span><span className="mt-1 block text-xs leading-relaxed text-gray-600">{location.address}</span></span>
                          {branch.id === location.id && <Check className="size-4 shrink-0" aria-hidden />}
                        </button>
                      ))}
                    </div>
                  )}
                  {step === 1 && (
                    <div className="space-y-2">
                      <p className="mb-3 text-xs text-gray-500">A few treatments from our {branch.name} catalogue.</p>
                      {treatments.map((item) => {
                        const selected = item.categoryId === treatment.categoryId && item.treatmentId === treatment.treatmentId
                        return (
                          <button key={`${item.categoryId}:${item.treatmentId}`} type="button" aria-pressed={selected}
                            onClick={() => { setTreatmentId(`${item.categoryId}:${item.treatmentId}`); setTimeIndex(0) }}
                            className={`${choiceClass} flex w-full items-center gap-3 px-2 ${selected ? 'bg-[var(--derma-purple)]/10 text-[var(--derma-purple-dark)]' : 'bg-gray-50 text-gray-700 hover:bg-gray-100'}`}>
                            {item.image ? <Image src={item.image} alt="" width={64} height={64} className="size-14 shrink-0 rounded-lg object-cover" sizes="56px" /> : <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-lg bg-white"><CalendarDays className="size-5" /></span>}
                            <span className="min-w-0 flex-1"><span className="block text-sm font-semibold leading-snug">{item.treatmentName}</span><span className="mt-1 block text-xs text-gray-600">{item.variantLabel ? `${item.variantLabel} · ` : ''}{item.duration} min · {naira(item.priceKobo / 100)}</span></span>
                            {selected && <Check className="size-4 shrink-0" aria-hidden />}
                          </button>
                        )
                      })}
                    </div>
                  )}
                  {step === 2 && (
                    <div>
                      <p className="mb-3 flex items-center gap-1.5 text-xs text-gray-500"><CalendarDays className="size-3.5" aria-hidden />Example dates · {branch.name}</p>
                      <div className="grid grid-cols-3 gap-2">
                        {days.map((item, index) => (
                          <button key={item.iso} type="button" aria-pressed={day.iso === item.iso} onClick={() => { setDayIndex(index); setTimeIndex(0) }}
                            className={`${choiceClass} !text-center py-3 ${day.iso === item.iso ? 'bg-[var(--derma-purple)] text-white' : 'bg-gray-50 text-gray-700 hover:bg-gray-100'}`}>
                            <span className="block text-xs">{item.short}</span><span className="my-1 block text-lg font-semibold tabular-nums">{item.day}</span><span className="block text-xs">{item.month}</span>
                          </button>
                        ))}
                      </div>
                      <p className="mb-3 mt-5 flex items-center gap-1.5 text-xs text-gray-500"><Clock3 className="size-3.5" aria-hidden />Example times · Lagos time</p>
                      <div className="grid grid-cols-3 gap-2">
                        {times.map((item, index) => <button key={item} type="button" aria-pressed={time === item} onClick={() => setTimeIndex(index)}
                          className={`${choiceClass} !text-center tabular-nums ${time === item ? 'bg-[var(--derma-purple)] text-white' : 'bg-gray-50 text-gray-700 hover:bg-gray-100'}`}>{item}</button>)}
                      </div>
                      <p className="mt-3 text-xs leading-relaxed text-gray-500">These are sample times, not live availability. Your actual options appear when you book.</p>
                    </div>
                  )}
                  {step === 3 && (
                    <>
                      <AppointmentTicket dateISO={day.iso} time={time} minutes={treatment.duration} branch={branch.name} address={branch.address}
                        lines={[{ key: treatment.treatmentId, name: treatment.treatmentName, option: treatment.variantLabel, detail: `${treatment.duration} min`, price: naira(treatment.priceKobo / 100) }]}
                        total={<div className="flex items-center justify-between gap-3 text-sm font-semibold text-gray-900"><span>Example total</span><span className="tabular-nums text-[var(--derma-purple)]">{naira(treatment.priceKobo / 100)}</span></div>} />
                      <p className="mt-3 text-xs leading-relaxed text-gray-500">Review your visit before payment. No payment is taken here.</p>
                    </>
                  )}
                </>
              )}

              <div className="mt-4 flex items-center justify-between gap-3">
                <button type="button" onClick={() => setStep(step === 0 ? 3 : step - 1)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2 text-xs font-semibold text-gray-600 hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-[var(--derma-purple)]">
                  <ArrowLeft className="size-3.5" aria-hidden />{step === 0 ? 'Back to review' : 'Back'}
                </button>
                <button type="button" onClick={() => setStep((step + 1) % 4)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--derma-purple)]/10 px-3 text-xs font-semibold text-[var(--derma-purple)] hover:bg-[var(--derma-purple)]/15 focus-visible:outline-2 focus-visible:outline-[var(--derma-purple)]">
                  {step === 3 ? 'Try the steps' : step === 2 ? 'Preview review' : `Next: ${STEPS[step + 1].toLowerCase()}`}<ArrowRight className="size-3.5" aria-hidden />
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 sm:px-5">
            <p className="text-xs text-gray-500">Your own visit?</p>
            <Link href="/booking" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--derma-purple)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--derma-purple-dark)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--derma-purple)]">
              Book an appointment<ArrowRight className="size-4" aria-hidden />
            </Link>
          </div>
        </div>
        <BookingVersion />
      </div>
    </section>
  )
}
