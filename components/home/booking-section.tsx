'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, MessageCircle, Phone } from 'lucide-react'
import { LogoButterfly } from '@/components/previews/preview-parts'
import {
  EVERY_DAY,
  IKOYI_OPEN_DAYS,
  naira,
  nextOpenDays,
  type PreviewDay,
} from '@/components/previews/preview-data'
import { useLiveTreatments } from '@/components/previews/use-live-treatments'
import { visitDraft } from '@/components/previews/start-visit'
import { loadBookingDraft, saveBookingDraft } from '@/components/booking/wizard/use-booking-draft'

const BRANCHES = [
  { id: 'vi', name: 'Victoria Island', openDays: EVERY_DAY },
  { id: 'ikoyi', name: 'Ikoyi', openDays: IKOYI_OPEN_DAYS },
]

const PICKS = [
  {
    key: 'facial',
    short: 'Facial',
    image: '/images/dermaspace-facial-care-hd.jpg',
    position: 'object-[50%_92%]',
  },
  {
    key: 'massage',
    short: 'Massage',
    image:
      'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/beautiful-african-woman-resting-relaxing-with-sea-salt-back-spa-salon-5-768x512-1.jpg-qzDnc9aVQiTjypUgkMMu2l5wqwyRZG.webp',
    position: 'object-[12%_50%]',
  },
  {
    key: 'pedicure',
    short: 'Pedicure',
    image: '/images/dermaspace-nail-care-hd.jpg',
    position: 'object-[62%_50%]',
  },
] as const

/**
 * Start a real visit from the homepage: a treatment, a branch and a day.
 * The button opens /booking with all three filled in, on the time step.
 */
export default function BookingSection() {
  const [branch, setBranch] = useState(BRANCHES[0])
  const [pick, setPick] = useState<(typeof PICKS)[number]['key']>('facial')
  const [now, setNow] = useState<Date | null>(null)
  const [day, setDay] = useState<string | null>(null)
  const [touched, setTouched] = useState(false)
  const { treatments, catalog } = useLiveTreatments()

  // Dates come after mount so the server and the browser agree.
  useEffect(() => setNow(new Date()), [])

  const days = now ? nextOpenDays(now, 5, branch.openDays) : []
  const chosen = treatments[pick]
  // A day the new branch doesn't open falls back to its first open day.
  const chosenDay: PreviewDay | undefined = days.find((d) => d.iso === day) ?? days[0]

  const carryOver = () => {
    const saved = loadBookingDraft()
    // Don't replace a booking they already started unless they chose here.
    if (saved && !touched) return
    saveBookingDraft(visitDraft(branch.id, chosen, catalog, saved, chosenDay?.iso))
  }

  return (
    <section
      id="booking-section"
      aria-labelledby="booking-heading"
      className="scroll-mt-24 bg-white px-4 py-12 md:py-16"
    >
      <div className="mx-auto grid max-w-md overflow-hidden rounded-3xl bg-[#4A1458] p-3 text-white md:max-w-4xl md:grid-cols-2">
        {/* The treatments: the chosen photo opens, the others wait beside it */}
        <fieldset className="order-2 min-w-0 md:order-1">
          <legend className="sr-only">Treatment</legend>
          <div className="flex h-48 gap-2 md:h-full md:min-h-[360px]">
            {PICKS.map((p) => {
              const on = p.key === pick
              return (
                <label
                  key={p.key}
                  style={{ flexGrow: on ? 2.2 : 1 }}
                  className="group relative min-w-0 basis-0 cursor-pointer overflow-hidden rounded-2xl bg-[#7B2D8E] transition-[flex-grow] duration-500 ease-out has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-white motion-reduce:transition-none"
                >
                  <input
                    type="radio"
                    name="visit-treatment"
                    aria-label={treatments[p.key].name}
                    checked={on}
                    onChange={() => {
                      setPick(p.key)
                      setTouched(true)
                    }}
                    className="sr-only"
                  />
                  <Image
                    src={p.image}
                    alt=""
                    fill
                    quality={90}
                    sizes="(max-width: 768px) 70vw, 300px"
                    referrerPolicy="no-referrer"
                    className={`object-cover ${p.position}`}
                  />
                  <span
                    className={`absolute inset-x-0 bottom-0 text-center text-xs font-semibold leading-tight transition-colors md:text-sm ${
                      on ? 'bg-white py-3 text-[#7B2D8E]' : 'bg-[#7B2D8E] py-3 text-white'
                    }`}
                  >
                    {p.short}
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>

        <div className="contents md:order-2 md:flex md:min-w-0 md:flex-col md:justify-center md:px-6 md:py-3">
          <div className="relative order-1 px-2 pb-4 pt-3 md:px-0 md:pt-0">
            <LogoButterfly className="absolute right-2 top-3 w-12 text-[#C79BDB] md:right-0 md:top-0" />
            <h2
              id="booking-heading"
              className="text-2xl font-bold leading-tight tracking-tight md:text-3xl"
            >
              Book your
              <span className="block font-serif italic text-[#EBDCF2]">spa day.</span>
            </h2>
          </div>

          <div className="order-3 px-2 pb-1 pt-4 md:p-0">
            <fieldset className="flex rounded-full bg-[#7B2D8E] p-1">
              <legend className="sr-only">Branch</legend>
              {BRANCHES.map((b) => (
                <label
                  key={b.id}
                  className={`flex min-h-10 flex-auto cursor-pointer items-center justify-center whitespace-nowrap rounded-full px-3 text-[13px] font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-white ${
                    b.id === branch.id ? 'bg-white text-[#7B2D8E]' : 'text-white'
                  }`}
                >
                  <input
                    type="radio"
                    name="visit-branch"
                    checked={b.id === branch.id}
                    onChange={() => {
                      setBranch(b)
                      setTouched(true)
                    }}
                    className="sr-only"
                  />
                  {b.name}
                </label>
              ))}
            </fieldset>

            <fieldset className="mt-3 min-w-0">
              <legend className="sr-only">Day</legend>
              <div className="grid min-h-[60px] grid-cols-5 gap-2">
                {days.map((d) => {
                  const on = d.iso === chosenDay?.iso
                  return (
                    <label
                      key={d.iso}
                      className={`flex h-[60px] cursor-pointer flex-col items-center justify-center rounded-full border transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-white ${
                        on ? 'border-white bg-white text-[#7B2D8E]' : 'border-[#9A5BAA] text-white hover:border-white'
                      }`}
                    >
                      <input
                        type="radio"
                        name="visit-day"
                        aria-label={`${d.long} ${d.day} ${d.month}`}
                        checked={on}
                        onChange={() => {
                          setDay(d.iso)
                          setTouched(true)
                        }}
                        className="sr-only"
                      />
                      <span className="text-[11px]">{d.short}</span>
                      <span className="mt-1 text-base font-semibold leading-none tabular-nums">{d.day}</span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            <div className="mt-4 flex items-end justify-between gap-4" aria-live="polite">
              <div className="min-w-0">
                <p className="text-balance text-sm font-semibold leading-snug">{chosen.name}</p>
                <p className="mt-0.5 text-xs text-[#EBDCF2]">
                  {chosen.minutes} min{chosenDay && `, ${chosenDay.long} ${chosenDay.day} ${chosenDay.month}`}
                </p>
              </div>
              <p className="shrink-0 text-lg font-bold leading-none tabular-nums">
                {naira(chosen.naira)}
              </p>
            </div>

            <Link
              href="/booking"
              onClick={carryOver}
              className="group mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#7B2D8E] outline-none transition-colors hover:bg-[#F6EEF9] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#4A1458]"
            >
              See open times
              <ArrowRight
                className="size-4 transition-transform motion-safe:group-hover:translate-x-1"
                aria-hidden
              />
            </Link>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-x-6 text-[13px] font-medium text-[#EBDCF2]">
              <a href="tel:+2349061836625" className="inline-flex min-h-11 items-center gap-1.5 hover:text-white">
                <Phone className="size-4" aria-hidden />
                Call us
              </a>
              <a
                href="https://wa.me/2349013134945"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1.5 hover:text-white"
              >
                <MessageCircle className="size-4" aria-hidden />
                WhatsApp
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
