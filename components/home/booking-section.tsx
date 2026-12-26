'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { ArrowRight, Clock3, MessageCircle, Phone } from 'lucide-react'
import { DrawnTick, LogoButterfly, PauseButton, TickDisc, motion } from '@/components/previews/preview-parts'
import { PREVIEW_TIME, endTime, naira, nextOpenDays, type PreviewDay } from '@/components/previews/preview-data'
import { useLiveTreatments } from '@/components/previews/use-live-treatments'
import { useTimeline } from '@/components/previews/use-timeline'

// The homepage is an example, not a second booking form. Keep the real
// booking link available throughout, even before the first tick.
const DURATIONS = [850, 1450, 1650, 3900]

export default function BookingSection() {
  const ref = useRef<HTMLElement>(null)
  const [visit, setVisit] = useState<PreviewDay>()
  const { facial } = useLiveTreatments()
  const timeline = useTimeline(ref, DURATIONS, () => timeline.jump(0))
  const step = timeline.reduced ? DURATIONS.length - 1 : timeline.step

  useEffect(() => {
    setVisit(nextOpenDays(new Date())[1])
  }, [])

  return (
    <section
      id="booking-section"
      ref={ref}
      aria-labelledby="booking-heading"
      className="scroll-mt-24 bg-[#FAF6FC] px-4 py-5 md:py-14"
    >
      <div className="mx-auto grid max-w-lg overflow-hidden rounded-3xl bg-white md:max-w-5xl md:grid-cols-2 md:grid-rows-[1fr_auto]">
        <div className="@container relative isolate flex min-h-32 items-center overflow-hidden bg-[#4A1458] px-5 py-4 sm:min-h-40 sm:px-6 md:min-h-52 md:items-start md:pt-10 lg:items-center lg:pt-4">
          <h2
            id="booking-heading"
            className="relative z-10 text-[clamp(1.375rem,9cqw,2.5rem)] font-bold leading-[1.08] tracking-tight text-white"
          >
            Book your
            <span className="mt-0.5 block font-serif text-[1.14em] italic text-[#EBDCF2]">spa day.</span>
          </h2>
          <CalendarArt visit={visit} complete={step === 3} running={timeline.running} />
        </div>

        <div className="min-w-0 self-center px-4 pb-3 pt-1 sm:px-8 md:col-start-2 md:row-span-2 md:py-6">
          <div className="flex min-h-11 items-center justify-between gap-2 text-sm font-semibold text-[var(--derma-purple-dark)]">
            Booking preview
            <PauseButton
              paused={timeline.paused}
              onToggle={timeline.togglePaused}
              className="-mr-2 text-[var(--derma-purple)] hover:bg-[#F7F1FA]"
            />
          </div>
          <p className="sr-only">
            Choose a branch, treatment and time. Review your appointment before paying.
          </p>
          <ol aria-hidden="true" className="divide-y divide-[#F1E8F5]">
            <Choice
              picked={step >= 1}
              prompt="Choose a branch"
              value="Ikoyi"
              detail="Dolphin Extension Estate"
              image="/images/spaces-hd/ikoyi-lounge-area.jpg"
            />
            <Choice
              picked={step >= 2}
              prompt="Choose a treatment"
              value={facial.name}
              detail={`${facial.minutes} min · ${naira(facial.naira)}`}
              image="/images/spaces-hd/ikoyi-treatment-room.jpg"
            />
            <Choice
              picked={step >= 3 && !!visit}
              prompt="Pick a time"
              value={`${PREVIEW_TIME} to ${endTime(PREVIEW_TIME, facial.minutes)}`}
              detail={visit ? `${visit.short} ${visit.day} ${visit.month} · Lagos time` : ''}
            />
          </ol>
        </div>

        <div className="px-4 pb-1.5 sm:px-8 md:pb-2 md:pt-5">
          <a
            href="/booking"
            className="group flex min-h-12 items-center justify-center gap-2 rounded-full bg-[var(--derma-purple)] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--derma-purple-dark)] focus-visible:outline-offset-2"
          >
            Book an appointment
            <ArrowRight className="size-5 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" aria-hidden="true" />
          </a>
          <div className="flex items-center justify-center gap-4 text-xs font-semibold text-[var(--derma-purple)] sm:text-sm">
            <a href="tel:+2349061836625" className="inline-flex min-h-11 items-center gap-1.5 hover:underline">
              <Phone className="size-4" aria-hidden="true" />
              Call us
            </a>
            <span aria-hidden="true" className="h-4 w-px bg-[#EBDCF2]" />
            <a
              href="https://wa.me/2349013134945"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center gap-1.5 hover:underline"
            >
              <MessageCircle className="size-4" aria-hidden="true" />
              WhatsApp
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}

function Choice({ picked, prompt, value, detail, image }: {
  picked: boolean
  prompt: string
  value: string
  detail: string
  image?: string
}) {
  return (
    <li className="flex items-center gap-3 py-2 sm:py-3">
      <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-xl bg-[#EBDCF2] text-[var(--derma-purple)] sm:size-14">
        {image ? (
          <Image src={image} alt="" width={128} height={128} className="size-full object-cover object-[50%_80%]" />
        ) : <Clock3 className="size-6" />}
      </div>
      {/* Both labels size this row even when the catalog name wraps. */}
      <div className="grid min-w-0 flex-1 items-center text-sm leading-snug [overflow-wrap:anywhere] sm:text-base">
        <span className={`col-start-1 row-start-1 text-gray-600 ${picked ? 'invisible' : ''}`}>{prompt}</span>
        <span className={`col-start-1 row-start-1 ${picked ? motion.rise : 'invisible'}`}>
          <span className="block font-semibold tabular-nums text-gray-900">{value}</span>
          <span className="mt-0.5 block text-xs text-gray-600 sm:text-sm">{detail}</span>
        </span>
      </div>
      {picked ? <TickDisc wait={120} /> : <span className="size-5 shrink-0 rounded-full border-2 border-[#D9B8E6]" />}
    </li>
  )
}

/** A paper calendar in the same purples as the sign-in illustrations. */
function CalendarArt({ visit, complete, running }: { visit?: PreviewDay; complete: boolean; running: boolean }) {
  return (
    <div aria-hidden="true" className="absolute bottom-0 right-0 aspect-[180/132] w-[49%] max-w-44 sm:max-w-52 md:max-w-none">
      <svg viewBox="0 0 180 132" preserveAspectRatio="xMaxYMax meet" className="absolute size-full overflow-visible" fill="none">
        <circle cx="124" cy="100" r="97" fill="#7B2D8E" />
        <circle cx="123" cy="101" r="85" stroke="#A968BE" />
        <g fill="#A968BE">
          <path d="M142 112Q131 66 165 30Q174 79 142 112M151 117Q158 81 196 75Q183 113 151 117" />
          <path d="M57 146Q23 126 20 82Q62 100 57 146M51 141Q8 147 -4 112Q34 111 51 141" />
        </g>
        <path stroke="#4A1458" strokeWidth="1.6" d="M27 95L57 145M9 119L51 142M160 53L141 113M182 87L147 119" />
        <g transform="rotate(10 96 70)">
          <rect x="57" y="32" width="81" height="86" rx="12" fill="#26082F" />
          <rect x="54" y="28" width="81" height="86" rx="12" fill="#C79BDB" />
          <rect x="54" y="23" width="81" height="86" rx="12" fill="#FFF" />
          <path fill="#EBDCF2" d="M54 35Q54 23 66 23H123Q135 23 135 35V45H54Z" />
          {[72, 94, 116].map((x) => (
            <g key={x}>
              <circle cx={x} cy="33" r="5.5" fill="#4A1458" />
              <path stroke="#C79BDB" strokeWidth="6" strokeLinecap="round" d={`M${x} 17V33`} />
            </g>
          ))}
          {visit && (
            <g textAnchor="middle" fill="#4A1458" fontWeight="700">
              <text x="95" y="81" fontSize="38">{visit.day}</text>
              <text x="95" y="99" fontSize="15">{visit.month}</text>
            </g>
          )}
        </g>
      </svg>
      <LogoButterfly className={`absolute left-[5%] top-[16%] w-[17%] text-[#D9B8E6] ${running ? motion.flutter : ''}`} />
      {complete && (
        <span className={`${motion.pop} absolute bottom-[9%] right-[16%] grid aspect-square w-[23%] place-items-center rounded-full bg-[#4A1458] text-white`}>
          <DrawnTick className="size-3/5" wait={180} />
        </span>
      )}
    </div>
  )
}
