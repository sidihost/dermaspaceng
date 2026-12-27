'use client'

import { useState, type ReactNode } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, Clock3, Flower2, MapPin, MessageCircle, Phone, type LucideIcon } from 'lucide-react'
import { LogoButterfly, TickDisc } from '@/components/previews/preview-parts'
import { naira } from '@/components/previews/preview-data'
import { useLiveTreatments } from '@/components/previews/use-live-treatments'
import { visitDraft } from '@/components/previews/start-visit'
import { loadBookingDraft, saveBookingDraft } from '@/components/booking/wizard/use-booking-draft'

const BRANCHES = [
  {
    id: 'vi',
    name: 'Victoria Island',
    detail: 'Open every day',
    image: '/images/spaces-hd/vi-reception-area.jpg',
  },
  {
    id: 'ikoyi',
    name: 'Ikoyi',
    detail: 'Tuesday to Saturday',
    image: '/images/spaces-hd/ikoyi-reception.jpg',
  },
]

const PICKS = [
  { key: 'facial', image: '/images/dermaspace-facial-care-hd.jpg', position: 'object-[50%_85%]' },
  { key: 'massage', image: '/images/spaces-hd/vi-massage-room.jpg', position: 'object-center' },
  { key: 'pedicure', image: '/images/dermaspace-nail-care-hd.jpg', position: 'object-[50%_60%]' },
] as const

/**
 * Start a real visit from the homepage. Two choices branch off one line;
 * the button opens /booking with both already filled in, on the time step.
 */
export default function BookingSection() {
  const [branch, setBranch] = useState(BRANCHES[0])
  const [pick, setPick] = useState<(typeof PICKS)[number]['key']>('facial')
  const [touched, setTouched] = useState(false)
  const { treatments, catalog } = useLiveTreatments()
  const chosen = treatments[pick]

  const carryOver = () => {
    const saved = loadBookingDraft()
    // Don't replace a booking they already started unless they chose here.
    if (saved && !touched) return
    saveBookingDraft(visitDraft(branch.id, chosen, catalog, saved))
  }

  return (
    <section
      id="booking-section"
      aria-labelledby="booking-heading"
      className="scroll-mt-24 bg-[#FAF6FC] px-4 py-10 md:py-16"
    >
      <div className="mx-auto grid max-w-lg overflow-hidden rounded-3xl bg-white md:max-w-6xl md:grid-cols-[5fr_7fr]">
        {/* The branch they are choosing */}
        <div className="flex flex-col bg-[#4A1458]">
          <div className="relative overflow-hidden px-5 pb-6 pt-7 sm:px-8 md:pb-8 md:pt-10">
            <LogoButterfly className="absolute right-5 top-6 w-20 text-[#C79BDB] sm:right-8 md:w-24" />
            <h2
              id="booking-heading"
              className="relative text-[28px] font-bold leading-[1.08] tracking-tight text-white sm:text-[34px] lg:text-[40px]"
            >
              Book your
              <span className="mt-0.5 block font-serif text-[1.14em] italic text-[#EBDCF2]">spa day.</span>
            </h2>
            <p className="relative mt-3 max-w-[30ch] text-sm leading-relaxed text-[#EBDCF2]">
              Pick a branch and a treatment. We&apos;ll show you the open times next.
            </p>
          </div>
          <div className="relative aspect-[2/1] overflow-hidden md:aspect-auto md:min-h-64 md:flex-1">
            {BRANCHES.map((b) => (
              <Image
                key={b.id}
                src={b.image}
                alt={b.id === branch.id ? `Reception at Dermaspace ${b.name}` : ''}
                fill
                quality={90}
                sizes="(max-width: 768px) 100vw, 480px"
                className={`object-cover object-[50%_30%] transition-opacity duration-500 motion-reduce:transition-none ${
                  b.id === branch.id ? 'opacity-100' : 'opacity-0'
                }`}
              />
            ))}
          </div>
        </div>

        {/* The visit, one line from branch to time */}
        <div className="min-w-0 px-4 pb-5 pt-6 sm:px-8 sm:pb-8 md:pt-8">
          <Stage icon={MapPin} title="Where">
            {BRANCHES.map((b) => (
              <Option
                key={b.id}
                group="visit-branch"
                on={b.id === branch.id}
                onPick={() => {
                  setBranch(b)
                  setTouched(true)
                }}
                image={b.image}
                title={b.name}
                detail={b.detail}
              />
            ))}
          </Stage>

          <Stage icon={Flower2} title="What">
            {PICKS.map((p) => (
              <Option
                key={p.key}
                group="visit-treatment"
                on={p.key === pick}
                onPick={() => {
                  setPick(p.key)
                  setTouched(true)
                }}
                image={p.image}
                position={p.position}
                title={treatments[p.key].name}
                detail={`${treatments[p.key].minutes} min`}
                price={naira(treatments[p.key].naira)}
              />
            ))}
          </Stage>

          <div className="flex items-center gap-3">
            <StageIcon icon={Clock3} />
            <div className="min-w-0">
              <p className="text-base font-semibold leading-tight text-gray-900">When</p>
              <p className="mt-0.5 text-sm leading-snug text-gray-600">
                Open times at {branch.name} come next
              </p>
            </div>
          </div>

          <Link
            href="/booking"
            onClick={carryOver}
            className="group mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#7B2D8E] px-6 py-3 text-base font-semibold text-white outline-none transition-colors hover:bg-[#6B2278] focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2"
          >
            Choose a time
            <ArrowRight
              className="size-5 transition-transform motion-safe:group-hover:translate-x-1"
              aria-hidden
            />
          </Link>
          <div className="mt-2 flex flex-wrap items-center justify-center gap-x-4 text-[13px] font-semibold sm:gap-x-5 sm:text-sm text-[#7B2D8E]">
            <Link href="/services" className="inline-flex min-h-11 items-center hover:underline">
              All treatments
            </Link>
            <a
              href="tel:+2349061836625"
              className="inline-flex min-h-11 items-center gap-1.5 hover:underline"
            >
              <Phone className="size-4" aria-hidden />
              Call us
            </a>
            <a
              href="https://wa.me/2349013134945"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 hover:underline"
            >
              <MessageCircle className="size-4" aria-hidden />
              WhatsApp
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}

function StageIcon({ icon: Icon }: { icon: LucideIcon }) {
  return (
    <span className="relative z-10 grid size-9 shrink-0 place-items-center rounded-full bg-[#7B2D8E] text-white">
      <Icon className="size-[18px]" aria-hidden />
    </span>
  )
}

function Stage({ icon, title, children }: { icon: LucideIcon; title: string; children: ReactNode }) {
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">{title}</legend>
      <div className="flex items-center gap-3" aria-hidden>
        <StageIcon icon={icon} />
        <p className="text-base font-semibold text-gray-900">{title}</p>
      </div>
      <div className="ml-[17px] pb-4 pt-2">{children}</div>
    </fieldset>
  )
}

/** One choice, joined to the line by a curved branch. */
function Option({
  group,
  on,
  onPick,
  image,
  position = 'object-center',
  title,
  detail,
  price,
}: {
  group: string
  on: boolean
  onPick: () => void
  image: string
  position?: string
  title: string
  detail: string
  price?: string
}) {
  return (
    <div className="relative py-1 pl-7">
      {/* the trunk, long enough to reach the next stage */}
      <span aria-hidden className="absolute -bottom-6 -top-3 left-0 w-0.5 bg-[#E3CCEC]" />
      <span
        aria-hidden
        className={`absolute -top-1 left-0 h-[calc(50%+5px)] w-7 rounded-bl-2xl border-b-2 border-l-2 transition-colors ${
          on ? 'border-[#7B2D8E]' : 'border-[#E3CCEC]'
        }`}
      />
      <label
        className={`relative flex cursor-pointer items-center gap-3 rounded-2xl border p-2 pr-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#7B2D8E] has-[:focus-visible]:ring-offset-2 ${
          on ? 'border-[#7B2D8E] bg-[#F6EEF9]' : 'border-[#EBDCF2] bg-white hover:border-[#C79BDB]'
        }`}
      >
        <input type="radio" name={group} checked={on} onChange={onPick} className="sr-only" />
        <span className="relative size-12 shrink-0 overflow-hidden rounded-xl bg-[#EBDCF2]">
          <Image src={image} alt="" fill sizes="96px" className={`object-cover ${position}`} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold leading-snug text-gray-900">{title}</span>
          <span className="mt-0.5 block text-[13px] leading-snug text-gray-600">
            {detail}
            {price && (
              <>
                {' · '}
                <span className="font-semibold tabular-nums text-[#7B2D8E]">{price}</span>
              </>
            )}
          </span>
        </span>
        {on ? (
          <TickDisc />
        ) : (
          <span className="size-5 shrink-0 rounded-full border-2 border-[#D9B8E6]" aria-hidden />
        )}
      </label>
    </div>
  )
}
