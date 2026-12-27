'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, ArrowUp, CalendarCheck, CalendarSync, Flower2, Wallet } from 'lucide-react'
import SectionHeader from '@/components/shared/section-header'
import { ButterflyLogo } from '@/components/shared/butterfly-logo'
import {
  DrawnTick,
  LogoButterfly,
  PauseButton,
  TickDisc,
  Words,
  delay,
  motion,
} from '@/components/previews/preview-parts'
import {
  JOBS,
  PREVIEW_TIME,
  TOP_UP_NAIRA,
  jobScript,
  naira,
  nextOpenDays,
  type JobId,
  type PreviewDay,
} from '@/components/previews/preview-data'
import { useLiveTreatments } from '@/components/previews/use-live-treatments'
import { useTimeline } from '@/components/previews/use-timeline'
import { AIConnections } from '@/components/home/ai-connections'
import { useAuth } from '@/hooks/use-auth'

/* ------------------------------------------------------------------
 * Homepage Derma AI section.
 *
 * Pick a job and watch Derma AI do it: the request types itself, the
 * assistant's real steps tick off one by one, then the result appears.
 * Steps use the same words as the live chat (see preview-data.ts).
 * ------------------------------------------------------------------ */

const ICONS: Record<JobId, typeof Wallet> = {
  book: CalendarCheck,
  move: CalendarSync,
  wallet: Wallet,
  skin: Flower2,
}

const CONNECTION_ASK: Record<JobId, string> = {
  book: 'Book me a facial',
  move: 'Move my massage',
  wallet: 'Top up my wallet',
  skin: 'What helps breakouts?',
}

const TYPE_MS = 26
const openChat = () => window.dispatchEvent(new Event('openDermaAI'))

export default function AISection() {
  const { user, isAuthenticated } = useAuth()
  const firstName = isAuthenticated ? user?.firstName || null : null

  const stageRef = useRef<HTMLDivElement | null>(null)
  const [active, setActive] = useState(0)
  // Once someone picks a job we stay on it instead of moving on.
  const [picked, setPicked] = useState(false)
  const [days, setDays] = useState<PreviewDay[] | null>(null)
  useEffect(() => setDays(nextOpenDays(new Date())), [])

  const job = JOBS[active]
  const script = useMemo(() => (days ? jobScript(job.id, days) : null), [days, job.id])
  const durations = useMemo(
    () => [(script?.ask.length ?? 40) * TYPE_MS + 500, ...job.steps.map(() => 1050), 900, 5200],
    [script, job],
  )
  const total = durations.reduce((a, b) => a + b, 0)

  const timeline = useTimeline(stageRef, durations, () => {
    if (picked) return
    setActive((i) => (i + 1) % JOBS.length)
    timeline.jump(0)
  })
  const { running, reduced } = timeline
  const step = reduced ? durations.length - 1 : timeline.step

  const pick = (i: number) => {
    setPicked(true)
    setActive(i)
    timeline.jump(0)
  }

  const progress = {
    animationDuration: `${total}ms`,
    animationPlayState: running ? 'running' : 'paused',
  } as const

  return (
    <section
      className="overflow-hidden bg-white py-12 md:py-16"
      aria-labelledby="derma-ai-heading"
    >
      <div className="relative mx-auto max-w-7xl px-4">
        <SectionHeader
          title={firstName ? 'Just tell it,' : 'Ask. It'}
          highlight={firstName ? 'it\u2019s done' : 'handles it.'}
          description={
            firstName
              ? `${firstName}, ask Derma AI like you would a friend at the front desk. It gets bookings ready, moves visits and tops up your wallet.`
              : 'Derma AI gets your booking ready, moves visits, tops up your wallet and finds what your skin needs. One chat, day or night.'
          }
        />
        <h3 id="derma-ai-heading" className="sr-only">
          Meet Derma AI
        </h3>

        <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-14">
          {/* ---------------- The jobs (large screens) ---------------- */}
          <div className="order-2 lg:order-1">
            <ul className="hidden lg:block">
              {JOBS.map((j, i) => {
                const Icon = ICONS[j.id]
                const on = i === active
                return (
                  <li key={j.id}>
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => pick(i)}
                      className="group relative flex w-full gap-4 py-4 pl-6 pr-2 text-left"
                    >
                      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-[3px] bg-[#EBDCF2]">
                        {on && (
                          <span
                            key={`${j.id}-${picked}`}
                            className={`${motion.progressY} absolute inset-0 bg-[#7B2D8E]`}
                            style={progress}
                          />
                        )}
                      </span>
                      <span
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors ${
                          on
                            ? 'bg-[#7B2D8E] text-white'
                            : 'bg-[#7B2D8E]/10 text-[#7B2D8E] group-hover:bg-[#EBDCF2]'
                        }`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="min-w-0">
                        <span
                          className={`block text-base font-semibold leading-tight transition-colors ${
                            on ? 'text-[#7B2D8E]' : 'text-gray-900'
                          }`}
                        >
                          {j.title}
                        </span>
                        <span className="mt-1 block text-sm leading-relaxed text-gray-600">{j.copy}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>

            <div className="flex flex-col gap-3 sm:flex-row sm:justify-center lg:mt-8 lg:justify-start">
              <button
                type="button"
                onClick={openChat}
                className="group inline-flex items-center justify-center gap-2 rounded-full bg-[#7B2D8E] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#6B2278]"
              >
                {firstName ? 'Open Derma AI' : 'Try Derma AI free'}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </button>
              <Link
                href={firstName ? '/dashboard' : '/services'}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-gray-200 bg-white px-6 py-3.5 text-sm font-semibold text-gray-900 transition-colors hover:border-[#7B2D8E]/30 hover:text-[#7B2D8E]"
              >
                {firstName ? 'Go to dashboard' : 'Browse services'}
              </Link>
            </div>
            {!firstName && (
              <p className="mt-4 text-center text-xs text-gray-500 lg:text-left">
                Sign in to book, move a visit or top up.
              </p>
            )}
          </div>

          {/* ------------------------ The stage ------------------------ */}
          <div
            ref={stageRef}
            className="relative order-1 mx-auto w-full max-w-xl overflow-hidden rounded-[28px] bg-[#4A1458] p-3 sm:p-6 lg:order-2 lg:max-w-none lg:px-14 lg:pb-12 lg:pt-[104px]"
          >
            {/* Perched on the window's edge. */}
            <LogoButterfly
              className={`${motion.flutter} pointer-events-none absolute right-5 top-6 w-[72px] text-[#C79BDB] sm:right-9 sm:top-7 lg:right-20 lg:top-7 lg:w-28`}
            />

            {/* On phones the job is named here, above the window. */}
            <div key={job.id} className="relative min-h-[118px] px-2 pb-4 pr-24 pt-3 lg:hidden">
              <p className={`${motion.rise} text-xl font-semibold leading-tight text-white`}>{job.title}</p>
              <p
                className={`${motion.rise} mt-1.5 text-pretty text-sm leading-relaxed text-[#EBDCF2] sm:max-w-xs`}
                style={delay(90)}
              >
                {job.copy}
              </p>
            </div>

            <div className="relative overflow-hidden rounded-[20px] bg-white">
              <div className="flex min-h-14 items-center gap-2.5 border-b border-[#F1E8F5] pl-4 pr-1.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#7B2D8E] text-white">
                  <ButterflyLogo className="h-[18px] w-[18px]" />
                </span>
                <span className="flex-1 text-[15px] font-semibold text-gray-900">Derma AI</span>
                <PauseButton
                  paused={timeline.paused}
                  onToggle={timeline.togglePaused}
                  className="text-[#7B2D8E] hover:bg-[#F7F1FA]"
                />
              </div>

              <p className="sr-only">
                Preview: {job.title}. {job.copy}
              </p>
              <div aria-hidden="true" className="h-[420px] overflow-hidden px-4 py-4 sm:px-5">
                {script && days && (
                  <Conversation
                    key={job.id}
                    jobId={job.id}
                    ask={script.ask}
                    reply={script.reply}
                    steps={job.steps.map((x) => x.label)}
                    step={step}
                    running={running}
                    reduced={reduced}
                    days={days}
                  />
                )}
              </div>

              <div className="px-3 pb-3">
                <button
                  type="button"
                  onClick={openChat}
                  className="flex w-full items-center rounded-full bg-[#F7F1FA] py-1.5 pl-4 pr-1.5 text-left text-sm text-[#6B5572] transition-colors hover:bg-[#EBDCF2]"
                >
                  <span className="flex-1">Ask Derma AI anything</span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#7B2D8E] text-white">
                    <ArrowUp className="h-4 w-4" aria-hidden="true" />
                  </span>
                </button>
              </div>
            </div>

            <div className="relative mt-3 grid grid-cols-4 gap-1 lg:hidden">
              {JOBS.map((j, i) => {
                const Icon = ICONS[j.id]
                const on = i === active
                return (
                  <button
                    key={j.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => pick(i)}
                    className={`relative flex min-h-[60px] flex-col items-center justify-center gap-1 overflow-hidden rounded-xl text-xs font-medium transition-colors ${
                      on ? 'bg-[#7B2D8E] text-white' : 'text-[#EBDCF2] hover:bg-white/10'
                    }`}
                  >
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                    {j.tab}
                    {on && (
                      <span
                        key={`${j.id}-${picked}`}
                        aria-hidden="true"
                        className={`${motion.progressX} absolute inset-x-0 bottom-0 h-[3px] bg-[#C79BDB]`}
                        style={progress}
                      />
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        </div>

        <AIConnections
          request={`\u201C${CONNECTION_ASK[job.id]}\u201D`}
          used={job.steps.slice(0, step).map((x) => x.tool)}
        />
      </div>
    </section>
  )
}

/* ------------------------- The conversation ------------------------- */

function Conversation({
  jobId,
  ask,
  reply,
  steps,
  step,
  running,
  reduced,
  days,
}: {
  jobId: JobId
  ask: string
  reply: string
  steps: string[]
  step: number
  running: boolean
  reduced: boolean
  days: PreviewDay[]
}) {
  // 0 = typing, 1..n = working through the steps, n+1 = answer, n+2 = result
  const n = steps.length
  return (
    <div>
      <div className="flex justify-end">
        <p className="max-w-[86%] rounded-[18px] rounded-br-md bg-[#EBDCF2] px-4 py-2.5 text-[15px] leading-snug text-[#4A1458]">
          <Typed text={ask} done={reduced || step > 0} running={running} />
        </p>
      </div>

      <ol className="mt-4">
        {steps.slice(0, Math.min(step, n)).map((label, i) => {
          const done = step > i + 1
          return (
            <li key={label} className="relative flex items-center gap-3 pb-3">
              {i > 0 && (
                <span className={`${motion.rail} absolute -top-3 left-[9px] h-3 w-0.5 bg-[#C79BDB]`} />
              )}
              {done ? (
                <TickDisc />
              ) : (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center">
                  <span
                    className={`${motion.spin} h-[18px] w-[18px] rounded-full border-2 border-[#EBDCF2] border-t-[#7B2D8E]`}
                  />
                </span>
              )}
              <span
                className={`${motion.rise} text-sm leading-5 transition-colors duration-500 ${
                  done ? 'text-[#6B5572]' : 'font-medium text-[#4A1458]'
                }`}
              >
                {label}
              </span>
            </li>
          )
        })}
      </ol>

      {step > n && (
        <p className="mt-1 text-[15px] leading-relaxed text-gray-900">
          <Words text={reply} />
        </p>
      )}
      {step > n + 1 && (
        <div className={`${motion.rise} mt-3`}>
          <Result jobId={jobId} days={days} />
        </div>
      )}
    </div>
  )
}

/** Types text in place; the untyped part keeps its room so nothing jumps. */
function Typed({ text, done, running }: { text: string; done: boolean; running: boolean }) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (done || !running || count >= text.length) return
    const timer = window.setTimeout(() => setCount((c) => c + 1), TYPE_MS)
    return () => window.clearTimeout(timer)
  }, [count, done, running, text.length])
  if (done) return <>{text}</>
  return (
    <>
      {text.slice(0, count)}
      <span className="relative">
        <span className={`${motion.caret} absolute -left-px top-0 h-[1.1em] w-0.5 bg-[#7B2D8E]`} />
      </span>
      <span className="opacity-0">{text.slice(count)}</span>
    </>
  )
}

/* ---------------------------- The results --------------------------- */

const Frame = ({ children }: { children: ReactNode }) => (
  <div className="overflow-hidden rounded-2xl border border-[#E4D3EC]">{children}</div>
)

const CardButton = ({ children }: { children: ReactNode }) => (
  <div className="flex h-11 items-center justify-center bg-[#7B2D8E] text-sm font-semibold text-white">
    {children}
  </div>
)

function Result({ jobId, days }: { jobId: JobId; days: PreviewDay[] }) {
  const { treatments } = useLiveTreatments()
  const visit = days[1]
  const moved = days[2]

  if (jobId === 'book') {
    return (
      <Frame>
        <div className="flex items-center gap-3 p-3">
          <Image
            src="/images/spaces-hd/ikoyi-treatment-room.jpg"
            alt=""
            width={128}
            height={128}
            className="h-16 w-16 shrink-0 rounded-xl object-cover"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-snug text-gray-900">{treatments.facial.name}</p>
            <p className="mt-0.5 text-[13px] text-gray-600">
              Ikoyi, {visit.short} {visit.day} {visit.month}, {PREVIEW_TIME}
            </p>
            <p className="mt-0.5 text-sm font-semibold tabular-nums text-[#7B2D8E]">
              {naira(treatments.facial.naira)}
            </p>
          </div>
        </div>
        <CardButton>Confirm booking</CardButton>
      </Frame>
    )
  }

  if (jobId === 'move') {
    return (
      <Frame>
        <div className="border-b border-[#F1E8F5] px-4 py-2.5">
          <p className="text-sm font-semibold text-gray-900">{treatments.massage.name}</p>
          <p className="text-[13px] text-gray-600">Ikoyi, {treatments.massage.minutes} min</p>
        </div>
        <div className="flex items-center gap-2 p-3">
          <div className="relative flex-1 rounded-xl bg-[#F7F1FA] py-2 text-center text-[#8A7591]">
            <p className="text-[13px]">
              {visit.short} {visit.day} {visit.month}
            </p>
            <p className="relative mx-auto w-fit text-lg font-semibold leading-tight tabular-nums">
              {PREVIEW_TIME}
              <span
                className={`${motion.strike} absolute inset-x-[-4px] top-1/2 h-0.5 rounded-full bg-[#8A7591]`}
              />
            </p>
          </div>
          <ArrowRight className="h-4 w-4 shrink-0 text-[#7B2D8E]" />
          <div
            className={`${motion.pop} flex-1 rounded-xl bg-[#7B2D8E] py-2 text-center text-white`}
            style={delay(550)}
          >
            <p className="text-[13px] text-[#EBDCF2]">
              {moved.short} {moved.day} {moved.month}
            </p>
            <p className="flex items-center justify-center gap-1.5 text-lg font-semibold leading-tight tabular-nums">
              11:00
              <DrawnTick className="h-4 w-4" wait={900} />
            </p>
          </div>
        </div>
      </Frame>
    )
  }

  if (jobId === 'wallet') {
    return (
      <Frame>
        <div className="flex items-end justify-between gap-3 px-4 pb-4 pt-3.5">
          <div>
            <p className="text-[13px] text-gray-600">Wallet top-up</p>
            <p className="mt-0.5 text-[28px] font-semibold leading-none tracking-tight tabular-nums text-[#4A1458]">
              {naira(TOP_UP_NAIRA)}
            </p>
          </div>
          <Wallet className="h-7 w-7 text-[#C79BDB]" strokeWidth={1.75} />
        </div>
        <CardButton>Pay with Paystack</CardButton>
      </Frame>
    )
  }

  return (
    <Frame>
      {[treatments.acne, treatments.acneExtraction].map((t, i) => (
        <div
          key={t.id}
          className={`${motion.rise} flex items-center gap-3 px-3.5 py-2.5 ${i ? 'border-t border-[#F1E8F5]' : ''}`}
          style={delay(120 + i * 220)}
        >
          <TickDisc wait={300 + i * 220} />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-snug text-gray-900">{t.name}</p>
            <p className="text-[13px] text-gray-600">{t.minutes} min</p>
          </div>
          <p className="text-sm font-semibold tabular-nums text-[#7B2D8E]">{naira(t.naira)}</p>
        </div>
      ))}
      <CardButton>Book a free consultation</CardButton>
    </Frame>
  )
}
