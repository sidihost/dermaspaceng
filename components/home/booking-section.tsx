'use client'

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { ArrowRight, Calendar, Clock, Gift, Phone, RefreshCw } from 'lucide-react'
import SectionHeader from '@/components/shared/section-header'
import { AppointmentTicket } from '@/components/booking/appointment-ticket'
import {
  DrawnTick,
  PauseButton,
  Tap,
  TickDisc,
  delay,
  motion,
} from '@/components/previews/preview-parts'
import {
  PREVIEW_SLOTS,
  PREVIEW_TIME,
  naira,
  nextOpenDays,
  type PreviewDay,
} from '@/components/previews/preview-data'
import { useLiveTreatments } from '@/components/previews/use-live-treatments'
import { useTimeline } from '@/components/previews/use-timeline'

const FEATURES = [
  { icon: Calendar, title: 'Book at 2am if you want', desc: 'No more waiting for the shop to open' },
  { icon: Clock, title: 'See real availability', desc: 'Only times that are open right now' },
  { icon: Gift, title: 'Send a gift voucher', desc: 'Straight to their phone, no wrapping paper' },
  { icon: RefreshCw, title: 'Change your mind? Fine', desc: 'Reschedule or cancel with two taps' },
]

/* ------------------------------------------------------------------
 * The preview follows the real booking page: branch, treatment, time,
 * review. Each beat below is one moment of it.
 * ------------------------------------------------------------------ */
const BEATS = [
  { stage: 0, ms: 1300 }, // 0 branches
  { stage: 0, ms: 1200 }, // 1 branch picked
  { stage: 1, ms: 1300 }, // 2 treatments
  { stage: 1, ms: 1300 }, // 3 treatment picked
  { stage: 2, ms: 1000 }, // 4 days
  { stage: 2, ms: 900 }, //  5 day picked
  { stage: 2, ms: 1300 }, // 6 time picked
  { stage: 3, ms: 2600 }, // 7 review
  { stage: 3, ms: 5000 }, // 8 booked
]
const DURATIONS = BEATS.map((b) => b.ms)
const STAGES = [
  { label: 'Branch', first: 0, settled: 1, photo: '/images/spaces-hd/ikoyi-lounge-area.jpg', at: '50% 45%' },
  { label: 'Treatment', first: 2, settled: 3, photo: '/images/spaces-hd/ikoyi-treatment-room.jpg', at: '50% 100%' },
  { label: 'Time', first: 4, settled: 6, photo: '/images/spaces-hd/ikoyi-entrance.jpg', at: '50% 70%' },
  { label: 'Review', first: 7, settled: 8, photo: '/images/spaces-hd/ikoyi-reception.jpg', at: '50% 40%' },
]
const stageMs = (i: number) =>
  BEATS.filter((b) => b.stage === i).reduce((sum, b) => sum + b.ms, 0)

export default function BookingSection() {
  return (
    <section id="booking-section" className="overflow-hidden bg-[#FAF6FC] py-12 md:py-20">
      <div className="mx-auto max-w-7xl px-4">
        <SectionHeader
          title="Booking, but"
          highlight={'on\u00a0your\u00a0phone'}
          description="Online booking is now in beta. Pick a treatment, see real slots, pay, and be done, all without picking up the phone."
        />

        <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-14">
          <BookingPreview />

          <div>
            <ul className="mx-auto max-w-xl lg:max-w-none">
              {FEATURES.map((f, i) => (
                <li
                  key={f.title}
                  className={`flex items-center gap-4 py-3.5 ${i ? 'border-t border-[#EBDCF2]' : ''}`}
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#EBDCF2] text-[#7B2D8E]">
                    <f.icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-gray-900 md:text-base">{f.title}</h3>
                    <p className="mt-0.5 text-[13px] leading-relaxed text-gray-600 md:text-sm">{f.desc}</p>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mx-auto mt-6 grid max-w-xl grid-cols-2 gap-3 lg:max-w-none">
              <a
                href="/booking"
                className="col-span-2 inline-flex items-center justify-center gap-2 rounded-full bg-[#7B2D8E] px-5 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#6B2278]"
              >
                <Calendar className="h-4 w-4" aria-hidden="true" />
                Book Online
              </a>
              <a
                href="tel:+2349061836625"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#C79BDB] bg-white px-3 py-3 text-sm font-semibold text-[#7B2D8E] transition-colors hover:bg-[#F7F1FA]"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                Call to Book
              </a>
              <a
                href="https://wa.me/+2349013134945"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#C79BDB] bg-white px-3 py-3 text-sm font-semibold text-[#7B2D8E] transition-colors hover:bg-[#F7F1FA]"
              >
                WhatsApp Us
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

/* --------------------------- The preview --------------------------- */

function BookingPreview() {
  const ref = useRef<HTMLDivElement | null>(null)
  const [days, setDays] = useState<PreviewDay[] | null>(null)
  useEffect(() => setDays(nextOpenDays(new Date())), [])
  const treatments = useLiveTreatments()

  const timeline = useTimeline(ref, DURATIONS, () => timeline.jump(0))
  const { step: beat, running, reduced, jump } = timeline
  // With reduced motion, open on the finished booking.
  useEffect(() => {
    if (reduced) jump(BEATS.length - 1)
  }, [reduced, jump])

  const stage = BEATS[beat].stage
  const facial = treatments.facial
  const booked = beat === 8
  // The button "presses" on the last beat of each stage.
  const ready = beat === STAGES[stage].settled || stage === 3

  return (
    <div
      ref={ref}
      className="relative mx-auto w-full max-w-xl overflow-hidden rounded-[28px] bg-[#EBDCF2] p-3 sm:p-6 lg:mx-0 lg:max-w-none lg:px-24 lg:pb-8"
    >
      {/* Real rooms at Dermaspace Ikoyi */}
      <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[176px] sm:h-[270px] lg:h-[330px]">
        {STAGES.map((x, i) => (
          <Image
            key={x.photo}
            src={x.photo}
            alt=""
            fill
            sizes="(max-width: 1024px) 100vw, 720px"
            style={{ objectPosition: x.at }}
            className={`object-cover transition-opacity duration-1000 motion-reduce:transition-none ${
              i === stage ? 'opacity-100' : 'opacity-0'
            }`}
          />
        ))}
      </div>

      <div className="relative mt-[136px] overflow-hidden rounded-[20px] bg-white sm:mt-52 lg:mt-64">
        <div className="flex min-h-14 items-center gap-2 pl-4 pr-1.5">
          <span className="flex-1 text-[15px] font-semibold text-gray-900">
            {booked ? 'See you soon' : 'Book an appointment'}
          </span>
          <PauseButton
            paused={timeline.paused}
            onToggle={timeline.togglePaused}
            className="text-[#7B2D8E] hover:bg-[#F7F1FA]"
          />
        </div>
        <div aria-hidden="true" className="flex gap-1 px-4">
          {STAGES.map((x, i) => (
            <span key={x.label} className="h-1 flex-1 overflow-hidden rounded-full bg-[#EBDCF2]">
              {i <= stage && (
                <span
                  key={i === stage ? 'now' : 'done'}
                  className={`block h-full bg-[#7B2D8E] ${i === stage ? motion.progressX : ''}`}
                  style={{
                    animationDuration: `${stageMs(i)}ms`,
                    animationPlayState: running ? 'running' : 'paused',
                  }}
                />
              )}
            </span>
          ))}
        </div>

        <p className="sr-only">
          Preview of online booking: choose a branch, a treatment and a time, then review and pay.
        </p>
        <div aria-hidden="true">
          <div key={stage} className="h-[334px] overflow-hidden px-4 pt-4">
            {stage === 0 && <BranchStage picked={beat >= 1} />}
            {stage === 1 && (
              <TreatmentStage
                rows={[treatments.massage, facial, treatments.pedicure]}
                pickedId={beat >= 3 ? facial.id : null}
              />
            )}
            {stage === 2 && days && <TimeStage days={days} dayPicked={beat >= 5} timePicked={beat >= 6} />}
            {stage === 3 && days && (
              <AppointmentTicket
                dateISO={days[1].iso}
                time={PREVIEW_TIME}
                minutes={facial.minutes}
                branch="Ikoyi"
                address="Lagos"
                lines={[
                  {
                    key: facial.id,
                    name: facial.name,
                    detail: `${facial.minutes} min`,
                    price: naira(facial.naira),
                  },
                ]}
                total={
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm font-semibold text-[#4A1458]">Total</span>
                    <span className="text-xl font-bold leading-none tabular-nums text-[#4A1458]">
                      {naira(facial.naira)}
                    </span>
                  </div>
                }
              />
            )}
          </div>

          <div className="p-4 pt-3">
            <div
              key={`${stage}-${ready}-${booked}`}
              className={`flex h-12 items-center justify-center gap-2 rounded-xl text-sm font-semibold transition-colors ${
                booked
                  ? `${motion.rise} bg-[#4A1458] text-white`
                  : ready
                    ? `${stage < 3 ? motion.press : ''} bg-[#7B2D8E] text-white`
                    : 'bg-[#EBDCF2] text-[#7B2D8E]'
              }`}
              style={{ animationDelay: booked ? '0ms' : '650ms' }}
            >
              {booked ? (
                <>
                  <DrawnTick className="h-5 w-5" wait={200} />
                  Booked and paid
                </>
              ) : stage === 3 ? (
                'Pay & confirm'
              ) : (
                <>
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="relative mt-3 flex gap-1">
        {STAGES.map((x, i) => (
          <button
            key={x.label}
            type="button"
            aria-pressed={i === stage}
            onClick={() => jump(reduced ? x.settled : x.first)}
            className={`flex min-h-11 flex-auto items-center justify-center rounded-xl px-2 text-xs font-semibold transition-colors sm:text-[13px] ${
              i === stage ? 'bg-[#7B2D8E] text-white' : 'text-[#4A1458] hover:bg-white/60'
            }`}
          >
            {x.label}
          </button>
        ))}
      </div>
    </div>
  )
}

const rowClass = (on: boolean) =>
  `relative flex items-center gap-3 overflow-hidden rounded-2xl border p-2.5 transition-colors duration-300 ${
    on ? 'border-[#7B2D8E] bg-[#F7F1FA]' : 'border-[#EBDCF2] bg-white'
  }`

const Ring = ({ on }: { on: boolean }) =>
  on ? <TickDisc /> : <span className="h-5 w-5 shrink-0 rounded-full border-[1.5px] border-[#C79BDB]" />

function BranchStage({ picked }: { picked: boolean }) {
  const branches = [
    {
      name: 'Victoria Island',
      address: '237B Muri Okunola Street',
      photo: '/images/spaces-hd/vi-reception-area.jpg',
    },
    {
      name: 'Ikoyi',
      address: 'Dolphin Extension Estate',
      photo: '/images/spaces-hd/ikoyi-reception.jpg',
    },
  ]
  return (
    <>
      <p className={`${motion.rise} text-lg font-semibold text-gray-900`}>Choose your branch</p>
      <div className="mt-3 space-y-2.5">
        {branches.map((b, i) => {
          const on = picked && i === 1
          return (
            <div key={b.name} className={motion.rise} style={delay(100 + i * 110)}>
              <div className={rowClass(on)}>
                <Image
                  src={b.photo}
                  alt=""
                  width={192}
                  height={192}
                  className="h-[92px] w-[92px] shrink-0 rounded-xl object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold text-gray-900">{b.name}</p>
                  <p className="mt-0.5 text-[13px] leading-snug text-gray-600">{b.address}</p>
                </div>
                <Ring on={on} />
                {on && <Tap x="60%" />}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

function TreatmentStage({
  rows,
  pickedId,
}: {
  rows: { id: string; name: string; minutes: number; naira: number }[]
  pickedId: string | null
}) {
  return (
    <>
      <p className={`${motion.rise} text-lg font-semibold text-gray-900`}>Choose your treatment</p>
      <div className="mt-3 space-y-2.5">
        {rows.map((t, i) => {
          const on = pickedId === t.id
          return (
            <div key={t.id} className={motion.rise} style={delay(100 + i * 110)}>
              <div className={`${rowClass(on)} min-h-[74px] !px-4`}>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold leading-snug text-gray-900">{t.name}</p>
                  <p className="mt-0.5 text-[13px] text-gray-600">
                    {t.minutes} min
                    <span className="ml-3 font-semibold tabular-nums text-[#7B2D8E]">{naira(t.naira)}</span>
                  </p>
                </div>
                <Ring on={on} />
                {on && <Tap x="45%" />}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

function TimeStage({
  days,
  dayPicked,
  timePicked,
}: {
  days: PreviewDay[]
  dayPicked: boolean
  timePicked: boolean
}) {
  return (
    <>
      <p className={`${motion.rise} text-lg font-semibold text-gray-900`}>Pick a day and time</p>
      <div className="mt-3 grid grid-cols-5 gap-1.5">
        {days.map((d, i) => {
          const on = dayPicked && i === 1
          return (
            <div key={d.iso} className={motion.rise} style={delay(80 + i * 60)}>
              <div
                className={`relative overflow-hidden rounded-xl py-2.5 text-center transition-colors duration-300 ${
                  on ? 'bg-[#7B2D8E] text-white' : 'bg-[#F7F1FA] text-[#4A1458]'
                }`}
              >
                <p className={`text-xs ${on ? 'text-[#EBDCF2]' : 'text-[#6B5572]'}`}>{d.short}</p>
                <p className="mt-0.5 text-lg font-semibold leading-none tabular-nums">{d.day}</p>
                {on && <Tap />}
              </div>
            </div>
          )
        })}
      </div>
      {dayPicked && (
        <>
          <p className={`${motion.rise} mt-5 text-[13px] font-medium text-[#6B5572]`}>
            Open on {days[1].long}
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {PREVIEW_SLOTS.map((slot, i) => {
              const on = timePicked && slot === PREVIEW_TIME
              return (
                <div key={slot} className={motion.rise} style={delay(60 + i * 45)}>
                  <div
                    className={`relative flex h-12 items-center justify-center gap-1.5 overflow-hidden rounded-xl border text-sm font-semibold tabular-nums transition-colors duration-300 ${
                      on
                        ? 'border-[#7B2D8E] bg-[#7B2D8E] text-white'
                        : 'border-[#EBDCF2] bg-white text-gray-900'
                    }`}
                  >
                    {on && <DrawnTick className="h-3.5 w-3.5" />}
                    {slot}
                    {on && <Tap />}
                  </div>
                </div>
              )
            })}
          </div>
        </>
      )}
    </>
  )
}
