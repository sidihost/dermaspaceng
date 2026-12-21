"use client"

/**
 * /dashboard/consultations/[id]
 *
 * Customer-facing detail view for a single consultation request.
 * Read-only: status is managed by staff/admin. Reads from
 * /api/user/consultations/[id], which scopes ownership to the
 * signed-in user.
 *
 * Reading order: what the consultation is and where it stands (header,
 * journey and appointment), the conversation with the team, what the
 * member asked for, the personalised analysis, then their details.
 *
 * Strict Dermaspace visual language:
 *   • Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac (#FAF6FB),
 *     flat white surfaces, and 1px hairline borders.
 *   • ZERO gradients, ZERO shadows (no ring-* either), ZERO Sparkles or
 *     Zap icons. Status is plain text with a small dot, never a pill.
 *   • Playfair Display (font-serif) for display moments, Lexend Deca for UI.
 *   • Motion is a short fade on load and stays off for reduced motion.
 */

import * as React from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import useSWR from "swr"
import {
  ArrowLeft,
  Check,
  Clock,
  Mail,
  MapPin,
  Phone,
  RotateCw,
} from "lucide-react"
import { ConsultationResponsesSummary } from "@/components/consultation/consultation-responses-summary"
import type { ConsultationConversationReply } from "@/components/consultation/consultation-conversation"
import { CrescentWingLineArt } from "@/components/consultation/crescent-wing-line-art"
import {
  CONSULTATION_STEPS,
  ConsultationStatusText,
  consultationStepIndex,
} from "@/components/consultation/consultation-status"
import { UserAvatar } from "@/components/shared/user-avatar"
import { getRecommendationsEyebrow } from "@/lib/recommendations-label"
import { cn } from "@/lib/utils"

interface ConsultationAnalysis {
  summary: string
  concerns: { title: string; insight: string }[]
  recommendations: { title: string; reason: string }[]
  routineTips: string[]
  nextSteps: string
  disclaimer: string
}

interface ConsultationDetail {
  id: string
  firstName: string | null
  lastName: string | null
  email: string
  phone: string | null
  location: string | null
  appointmentDate: string | null
  appointmentTime: string | null
  concerns: string[]
  concernType: string | null
  notes: string | null
  status: string
  isAnonymous?: boolean
  analysis?: ConsultationAnalysis | null
  aiGeneratedAt?: string | null
  createdAt: string
  updatedAt: string | null
  customerAvatarUrl?: string | null
  replies?: ConsultationConversationReply[]
}

const LOCATION_LABELS: Record<string, string> = {
  vi: "Victoria Island",
  ikoyi: "Ikoyi",
}

const fetcher = (u: string) =>
  fetch(u).then((r) => {
    if (!r.ok) throw new Error("Failed to load")
    return r.json()
  })

// One entrance for every block: a short fade and lift, off for reduced motion.
const ENTER =
  "motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 motion-safe:fill-mode-both"

const CARD = "rounded-2xl border border-gray-200/80 bg-white"

function fullName(c: ConsultationDetail): string {
  const composed = [c.firstName, c.lastName].filter(Boolean).join(" ").trim()
  return composed || c.email
}

function capitalise(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function consultationTitle(c: ConsultationDetail): string {
  const type = c.concernType?.trim()
  return type ? `${capitalise(type)} consultation` : "Skin consultation"
}

function formatSent(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ""
  const day = d.toLocaleDateString("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  })
  const time = d.toLocaleTimeString("en-NG", { hour: "2-digit", minute: "2-digit" })
  return `${day} at ${time}`
}

function appointmentParts(date: string | null) {
  if (!date) return null
  const d = new Date(`${date}T00:00:00`)
  if (Number.isNaN(d.getTime())) return null
  return {
    day: d.toLocaleDateString("en-NG", { day: "numeric" }),
    month: d.toLocaleDateString("en-NG", { month: "short" }),
    long: d.toLocaleDateString("en-NG", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
  }
}

function SectionTitle({ title, sub }: { title: string; sub?: string }) {
  return (
    <div>
      <h2 className="font-serif text-xl font-semibold tracking-tight text-gray-900">{title}</h2>
      {sub && <p className="mt-1 text-[13px] text-gray-500">{sub}</p>}
    </div>
  )
}

/* ---------- Header: what it is, when it was sent, where it stands ---------- */

function Journey({ status }: { status: string }) {
  const done = consultationStepIndex(status)
  if (done < 0) return null
  return (
    <ol className="mt-7 grid grid-cols-4" aria-label="Consultation progress">
      {CONSULTATION_STEPS.map((step, i) => {
        const isDone = i <= done
        const isNext = i === done + 1
        return (
          <li key={step} className="relative pr-2" aria-current={isNext ? "step" : undefined}>
            {i < CONSULTATION_STEPS.length - 1 && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute left-3 right-0 top-[5px] h-px",
                  i < done ? "bg-[#7B2D8E]" : "bg-gray-200",
                )}
              />
            )}
            <span
              aria-hidden="true"
              className={cn(
                "relative z-10 block h-[11px] w-[11px] rounded-full",
                isDone
                  ? "bg-[#7B2D8E]"
                  : isNext
                    ? "border border-[#7B2D8E] bg-white"
                    : "border border-gray-300 bg-white",
              )}
            />
            <span
              className={cn(
                "mt-2.5 block text-[11px] leading-snug sm:text-xs",
                isDone ? "font-medium text-gray-900" : isNext ? "text-[#7B2D8E]" : "text-gray-400",
              )}
            >
              {step}
              <span className="sr-only">{isDone ? " (done)" : isNext ? " (next)" : ""}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}

function Header({ c }: { c: ConsultationDetail }) {
  const appt = appointmentParts(c.appointmentDate)
  const place = c.location ? LOCATION_LABELS[c.location] ?? c.location : null
  return (
    <header className={cn(CARD, "relative overflow-hidden", ENTER)}>
      <CrescentWingLineArt className="pointer-events-none absolute -right-10 -top-8 h-56 w-56 text-[#7B2D8E]/[0.14] sm:-right-6 sm:-top-10 sm:h-72 sm:w-72" />

      <div className="relative px-5 pb-6 pt-6 sm:px-8 sm:pb-7 sm:pt-8">
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#7B2D8E]">
          Consultation
        </p>
        <h1 className="mt-2 font-serif text-[30px] font-semibold leading-[1.1] tracking-tight text-gray-900 sm:text-[38px]">
          {consultationTitle(c)}
        </h1>

        <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-2 text-[13px] text-gray-500">
          <span className="inline-flex items-center gap-2 text-gray-700">
            <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#7B2D8E] text-[10px] font-semibold text-white">
              <UserAvatar
                avatarUrl={c.customerAvatarUrl}
                firstName={c.firstName}
                lastName={c.lastName}
                sizePx={48}
                alt={fullName(c)}
                fallback={(fullName(c) || "U").charAt(0).toUpperCase()}
                imgClassName="h-full w-full object-cover"
              />
            </span>
            {fullName(c)}
          </span>
          <span aria-hidden="true" className="hidden text-gray-300 sm:inline">·</span>
          <span className="basis-full sm:basis-auto">Sent {formatSent(c.createdAt)}</span>
        </div>

        <ConsultationStatusText status={c.status} withLine className="mt-5" />
        <Journey status={c.status} />
      </div>

      {/* Appointment: the fact the member came for, set as a calendar leaf. */}
      <div className="relative flex items-center gap-4 border-t border-[#7B2D8E]/10 bg-[#FAF6FB] px-5 py-5 sm:gap-5 sm:px-8">
        <div
          className={cn(
            "flex h-[68px] w-16 flex-shrink-0 flex-col items-center justify-center rounded-xl border bg-white",
            appt ? "border-[#7B2D8E]/20" : "border-dashed border-[#7B2D8E]/25",
          )}
        >
          {appt ? (
            <>
              <span className="text-[10px] font-medium uppercase tracking-[0.14em] text-[#7B2D8E]">
                {appt.month}
              </span>
              <span className="font-serif text-[28px] font-semibold leading-none text-[#5A1D6A]">
                {appt.day}
              </span>
            </>
          ) : (
            <Clock className="h-5 w-5 text-[#7B2D8E]/70" strokeWidth={1.5} aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0">
          <p className="text-xs text-[#7B2D8E]">{appt ? "Your appointment" : "Appointment"}</p>
          <p className="mt-0.5 text-[15px] font-medium text-gray-900 text-pretty sm:text-base">
            {appt ? appt.long : "Awaiting confirmation"}
          </p>
          <p className="mt-0.5 text-[13px] text-gray-500 text-pretty">
            {appt
              ? [c.appointmentTime, place].filter(Boolean).join(" · ") || "Time to be confirmed"
              : "We will confirm a date and time with you here."}
          </p>
        </div>
      </div>
    </header>
  )
}

/* ---------- The member's own request ---------- */

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5 py-4 first:pt-0 last:pb-0 sm:grid-cols-[150px_1fr] sm:gap-6">
      <dt className="text-[13px] text-gray-500">{label}</dt>
      <dd className="min-w-0 text-[15px] text-gray-900">{children}</dd>
    </div>
  )
}

function Request({ c }: { c: ConsultationDetail }) {
  if (c.concerns.length === 0 && !c.concernType && !c.notes) return null
  return (
    <section className={cn(CARD, "p-5 sm:p-8", ENTER)} aria-label="Your request">
      <SectionTitle title="Your request" sub="What you shared with us" />
      <dl className="mt-6 divide-y divide-gray-100">
        {c.concernType && <Row label="Treatment area">{capitalise(c.concernType)}</Row>}
        {c.concerns.length > 0 && (
          <Row label="Skin concerns">
            <ul className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              {c.concerns.map((concern, i) => (
                <li key={i} className="inline-flex items-center gap-3 capitalize">
                  {i > 0 && <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#7B2D8E]/40" />}
                  {concern}
                </li>
              ))}
            </ul>
          </Row>
        )}
        {c.notes && (
          <Row label="Your note">
            <p className="whitespace-pre-wrap border-l border-[#7B2D8E]/30 pl-4 leading-7 text-gray-700">
              {c.notes}
            </p>
          </Row>
        )}
      </dl>
    </section>
  )
}

/* ---------- Personalised analysis ---------- */

function AnalysisBlock({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-3 border-t border-gray-100 py-6 sm:grid-cols-[150px_1fr] sm:gap-6">
      <h3 className="text-[13px] font-medium text-[#5A1D6A]">{label}</h3>
      <div className="min-w-0">{children}</div>
    </div>
  )
}

function Analysis({ a }: { a: ConsultationAnalysis }) {
  return (
    <section className={cn(CARD, "overflow-hidden", ENTER)} aria-label="Your personalised skin analysis">
      <div className="px-5 pt-6 sm:px-8 sm:pt-8">
        <SectionTitle title="Your personalised skin analysis" sub="Prepared from the answers you shared" />
        {a.summary && (
          <p className="mt-5 font-serif text-lg leading-8 text-gray-800 text-pretty sm:text-[19px]">
            {a.summary}
          </p>
        )}
      </div>

      <div className="mt-6 px-5 sm:px-8">
        {a.concerns?.length > 0 && (
          <AnalysisBlock label="What we noticed">
            <ol className="space-y-5">
              {a.concerns.map((item, i) => (
                <li key={i} className="flex gap-4">
                  <span className="w-6 flex-shrink-0 font-serif text-lg leading-6 text-[#7B2D8E]/70 tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium text-gray-900">{item.title}</p>
                    <p className="mt-1 text-sm leading-6 text-gray-600 text-pretty">{item.insight}</p>
                  </div>
                </li>
              ))}
            </ol>
          </AnalysisBlock>
        )}

        {a.recommendations?.length > 0 && (
          <AnalysisBlock label={getRecommendationsEyebrow(true)}>
            <ul className="space-y-5">
              {a.recommendations.map((rec, i) => (
                <li key={i} className="flex gap-4">
                  <span className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border border-[#7B2D8E]/25 text-[#7B2D8E]">
                    <Check className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[15px] font-medium text-gray-900">{rec.title}</p>
                    <p className="mt-1 text-sm leading-6 text-gray-600 text-pretty">{rec.reason}</p>
                  </div>
                </li>
              ))}
            </ul>
          </AnalysisBlock>
        )}

        {a.routineTips?.length > 0 && (
          <AnalysisBlock label="While you wait">
            <ul className="space-y-3">
              {a.routineTips.map((tip, i) => (
                <li key={i} className="flex gap-3 text-sm leading-6 text-gray-700">
                  <span aria-hidden="true" className="mt-[10px] h-1 w-1 flex-shrink-0 rounded-full bg-[#7B2D8E]" />
                  <span className="text-pretty">{tip}</span>
                </li>
              ))}
            </ul>
          </AnalysisBlock>
        )}

        {a.nextSteps && (
          <AnalysisBlock label="What happens next">
            <p className="text-sm leading-6 text-gray-700 text-pretty">{a.nextSteps}</p>
          </AnalysisBlock>
        )}
      </div>

      {a.disclaimer && (
        <p className="border-t border-gray-100 bg-[#FAF6FB] px-5 py-4 text-xs leading-relaxed text-gray-500 text-pretty sm:px-8">
          {a.disclaimer}
        </p>
      )}
    </section>
  )
}

/* ---------- Contact details ---------- */

function Contact({ c }: { c: ConsultationDetail }) {
  const items = [
    c.location && { Icon: MapPin, label: "Studio", value: LOCATION_LABELS[c.location] ?? c.location },
    c.email && { Icon: Mail, label: "Email", value: c.email },
    c.phone && { Icon: Phone, label: "Phone", value: c.phone },
  ].filter(Boolean) as { Icon: typeof Mail; label: string; value: string }[]

  return (
    <section className={cn(CARD, "p-5 sm:p-8", ENTER)} aria-label="Contact details">
      <SectionTitle title="Contact details" sub="How our team will reach you" />
      {items.length > 0 && (
        <dl className="mt-6 grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1fr)] sm:gap-6">
          {items.map(({ Icon, label, value }) => (
            <div key={label} className="flex min-w-0 gap-3">
              <Icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#7B2D8E]/70" strokeWidth={1.5} aria-hidden="true" />
              <div className="min-w-0">
                <dt className="text-xs text-gray-500">{label}</dt>
                <dd className="mt-0.5 [overflow-wrap:anywhere] text-sm text-gray-900">{value}</dd>
              </div>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

/* ---------- Loading and error ---------- */

function Skeleton() {
  const bar = "rounded-full bg-[#7B2D8E]/[0.07] motion-safe:animate-pulse"
  return (
    <div className="space-y-5" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading your consultation</span>
      <div className={cn(CARD, "overflow-hidden")}>
        <div className="space-y-4 px-5 py-7 sm:px-8 sm:py-8">
          <div className={cn(bar, "h-3 w-24")} />
          <div className={cn(bar, "h-8 w-3/5")} />
          <div className={cn(bar, "h-3 w-2/5")} />
          <div className="grid grid-cols-4 gap-3 pt-5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={cn(bar, "h-2")} />
            ))}
          </div>
        </div>
        <div className="flex items-center gap-4 border-t border-[#7B2D8E]/10 bg-[#FAF6FB] px-5 py-5 sm:px-8">
          <div className="h-[68px] w-16 rounded-xl border border-[#7B2D8E]/15 bg-white" />
          <div className="flex-1 space-y-2.5">
            <div className={cn(bar, "h-3 w-28")} />
            <div className={cn(bar, "h-4 w-1/2")} />
          </div>
        </div>
      </div>
      {[0, 1].map((i) => (
        <div key={i} className={cn(CARD, "space-y-3 p-5 sm:p-8")}>
          <div className={cn(bar, "h-5 w-40")} />
          <div className={cn(bar, "h-3 w-full")} />
          <div className={cn(bar, "h-3 w-4/5")} />
        </div>
      ))}
    </div>
  )
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className={cn(CARD, "px-6 py-14 text-center sm:py-16", ENTER)} role="alert">
      <CrescentWingLineArt className="mx-auto h-16 w-16 text-[#7B2D8E]/50" />
      <h1 className="mt-5 font-serif text-2xl font-semibold tracking-tight text-gray-900">
        We couldn&apos;t load this consultation
      </h1>
      <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-500">
        It may have been removed, or you might not have access.
      </p>
      <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center gap-2 rounded-full bg-[#7B2D8E] px-5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]/40"
        >
          <RotateCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          Retry
        </button>
        <Link
          href="/dashboard/consultations"
          className="rounded-full px-4 py-2.5 text-[13px] font-medium text-[#7B2D8E] transition-colors hover:bg-[#FAF6FB]"
        >
          All consultations
        </Link>
      </div>
    </div>
  )
}

/* ---------- Page ---------- */

export default function ConsultationDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params?.id

  const { data, error, isLoading, mutate } = useSWR<{
    consultation: ConsultationDetail
  }>(id ? `/api/user/consultations/${id}` : null, fetcher, {
    revalidateOnFocus: true,
    refreshInterval: 15_000,
  })

  const c = data?.consultation

  React.useEffect(() => {
    if (!c?.id) return
    fetch("/api/user/activity", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        referenceType: "consultation",
        referenceId: c.id,
      }),
    }).catch(() => {})
  }, [c?.id])

  return (
    <div className="mx-auto max-w-3xl space-y-5 px-4 pb-28 pt-5 sm:pb-16 sm:space-y-6 sm:px-6 sm:pt-8">
      <Link
        href="/dashboard/consultations"
        className="group inline-flex items-center gap-2 rounded-full py-1 text-[13px] text-gray-500 transition-colors hover:text-[#7B2D8E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]/40"
      >
        <ArrowLeft
          className="h-4 w-4 transition-transform motion-safe:group-hover:-translate-x-0.5"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        Back to consultations
      </Link>

      {error && !data ? (
        <LoadError onRetry={() => mutate()} />
      ) : isLoading || !c ? (
        <Skeleton />
      ) : (
        <>
          <Header c={c} />

          <div className={ENTER}>
            <ConsultationResponsesSummary
              replies={c.replies ?? []}
              href={`/dashboard/consultations/${c.id}/responses`}
              customerLabel={c.firstName || "You"}
            />
          </div>

          <Request c={c} />

          {c.analysis && <Analysis a={c.analysis} />}

          <Contact c={c} />

          <p className="px-1 text-xs text-gray-400">
            Submitted{" "}
            {new Date(c.createdAt).toLocaleString("en-NG", {
              weekday: "short",
              month: "short",
              day: "numeric",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
        </>
      )}
    </div>
  )
}
