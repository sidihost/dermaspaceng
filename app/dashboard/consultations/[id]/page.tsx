"use client"

/**
 * /dashboard/consultations/[id]
 *
 * Customer-facing detail view for a single consultation request.
 * Read-only: status is managed by staff/admin. Reads from
 * /api/user/consultations/[id], which scopes ownership to the
 * signed-in user.
 */

import * as React from "react"
import Link from "next/link"
import { useParams } from "next/navigation"
import useSWR from "swr"
import {
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  MapPin,
  Phone,
  Mail,
  ArrowLeft,
  AlertTriangle,
  Loader2,
  FileText,
  Tag,
  ClipboardList,
  Check,
  Lightbulb,
} from "lucide-react"
import { ConsultationResponsesSummary } from "@/components/consultation/consultation-responses-summary"
import type { ConsultationConversationReply } from "@/components/consultation/consultation-conversation"
import { UserAvatar } from "@/components/shared/user-avatar"
import { getRecommendationsEyebrow } from "@/lib/recommendations-label"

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

// Brand-only status line. Hierarchy via purple intensity (never hue).
const STATUS: Record<
  string,
  { cls: string; label: string; Icon: typeof Clock }
> = {
  pending: { cls: "text-[#7B2D8E]", label: "Pending review", Icon: Clock },
  confirmed: { cls: "text-[#7B2D8E]", label: "Confirmed", Icon: CheckCircle2 },
  completed: { cls: "text-[#7B2D8E]", label: "Completed", Icon: CheckCircle2 },
  cancelled: { cls: "text-[#5A1D6A]", label: "Cancelled", Icon: XCircle },
}

const STEPS = ["Requested", "Confirmed", "Completed"]
const STEP_INDEX: Record<string, number> = {
  pending: 0,
  confirmed: 1,
  completed: 2,
}

function formatLong(date: string | null, time: string | null): string {
  if (!date) return "Awaiting confirmation"
  const long = new Date(`${date}T00:00:00`).toLocaleDateString("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  })
  return time ? `${long} at ${time}` : long
}

function fullName(c: ConsultationDetail): string {
  const composed = [c.firstName, c.lastName].filter(Boolean).join(" ").trim()
  return composed || c.email
}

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
    <div className="mx-auto max-w-2xl space-y-5 p-4 sm:p-6">
      <Link
        href="/dashboard/consultations"
        className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-[#7B2D8E]"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to consultations
      </Link>

      {error && !data ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#5A1D6A]/20 bg-[#5A1D6A]/[0.04] px-4 py-3.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#5A1D6A]" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#5A1D6A]">
              We couldn&apos;t load this consultation
            </p>
            <p className="text-xs text-[#5A1D6A]/80">
              It may have been removed, or you might not have access.
            </p>
          </div>
          <button
            onClick={() => mutate()}
            className="flex-shrink-0 rounded-lg bg-[#7B2D8E] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#5A1D6A] transition-colors"
          >
            Retry
          </button>
        </div>
      ) : isLoading || !c ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-[#7B2D8E]" />
        </div>
      ) : (
        <>
          {/* Header card — premium treatment: a 4px brand accent strip
              up top (same motif as the booking + voucher cards) and a
              soft radial wash so the card reads as elevated and clearly
              "ours" the moment it loads. */}
          <div className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white">
            <div className="h-1 bg-[#7B2D8E]" aria-hidden="true" />
            <div className="relative p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[#7B2D8E] text-sm font-bold text-white ring-1 ring-[#7B2D8E]/15">
                    <UserAvatar
                      avatarUrl={c.customerAvatarUrl}
                      firstName={c.firstName}
                      lastName={c.lastName}
                      sizePx={88}
                      alt={fullName(c)}
                      fallback={(fullName(c) || "U").charAt(0).toUpperCase()}
                      imgClassName="h-full w-full object-cover"
                    />
                  </span>
                  <div className="min-w-0">
                    <h1 className="truncate text-xl font-semibold tracking-tight text-gray-900">
                      {fullName(c)}
                    </h1>
                    <p className="mt-0.5 text-xs text-gray-500">
                      Consultation request
                    </p>
                  </div>
                </div>
                {(() => {
                  const cfg = STATUS[c.status] || STATUS.pending
                  return (
                    <span
                      className={`inline-flex items-center gap-1 py-1 text-[11px] font-semibold uppercase tracking-wider ${cfg.cls}`}
                    >
                      <cfg.Icon className="h-3 w-3" aria-hidden="true" />
                      {cfg.label}
                    </span>
                  )
                })()}
              </div>

              {/* Appointment block — the single most important fact for
                  the customer, so it gets the solid brand fill. */}
              <div
                className={`mt-4 flex items-center gap-3 rounded-xl px-4 py-3.5 ${
                  c.status === "cancelled"
                    ? "border border-dashed border-[#5A1D6A]/35 text-[#5A1D6A]"
                    : "bg-[#7B2D8E] text-white"
                }`}
              >
                <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-xl bg-white text-[#7B2D8E]">
                  <Calendar className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] opacity-75">
                    {c.status === "cancelled" ? "Cancelled" : c.appointmentDate ? "Appointment" : "Status"}
                  </p>
                  <p
                    className={`text-sm font-semibold text-pretty ${
                      c.status === "cancelled" ? "line-through" : ""
                    }`}
                  >
                    {formatLong(c.appointmentDate, c.appointmentTime)}
                  </p>
                  {c.location && (
                    <p className="mt-0.5 flex items-center gap-1 text-xs opacity-80">
                      <MapPin className="h-3 w-3 flex-shrink-0" aria-hidden="true" />
                      {LOCATION_LABELS[c.location] ?? c.location}
                    </p>
                  )}
                </div>
              </div>

              {/* Where the request is now. A cancelled request has no
                  path forward, so it shows no steps. */}
              {c.status !== "cancelled" && (
                <ol aria-label="Consultation progress" className="mt-5 flex">
                  {STEPS.map((step, i) => {
                    const current = STEP_INDEX[c.status] ?? 0
                    const reached = i <= current
                    return (
                      <li
                        key={step}
                        aria-current={i === current ? "step" : undefined}
                        className="relative flex flex-1 flex-col items-center gap-1.5"
                      >
                        {i > 0 && (
                          <span
                            aria-hidden="true"
                            className={`absolute right-1/2 top-3 mr-4 w-[calc(100%-2rem)] border-t-2 ${
                              reached ? "border-[#7B2D8E]" : "border-dashed border-[#7B2D8E]/30"
                            }`}
                          />
                        )}
                        <span
                          aria-hidden="true"
                          className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-[11px] font-semibold ${
                            reached
                              ? "border-[#7B2D8E] bg-[#7B2D8E] text-white"
                              : "border-[#7B2D8E]/30 bg-white text-[#7B2D8E]"
                          }`}
                        >
                          {reached ? <Check className="h-3.5 w-3.5" /> : i + 1}
                        </span>
                        <span
                          className={`text-[11px] ${
                            reached ? "font-semibold text-[#7B2D8E]" : "text-gray-500"
                          }`}
                        >
                          {step}
                        </span>
                      </li>
                    )
                  })}
                </ol>
              )}
            </div>
          </div>

          <ConsultationResponsesSummary
            replies={c.replies ?? []}
            href={`/dashboard/consultations/${c.id}/responses`}
            customerLabel={c.firstName || "You"}
          />

          {/* Concerns */}
          {(c.concerns.length > 0 || c.concernType) && (
            <div className="rounded-2xl border border-gray-200 bg-white p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                <Tag className="h-4 w-4 text-[#7B2D8E]" />
                Skin concerns
              </h2>
              {c.concernType && (
                <p className="mt-2 text-xs capitalize text-gray-600">
                  {c.concernType}
                </p>
              )}
              {c.concerns.length > 0 && (
                <ul className="mt-3 grid grid-cols-2 gap-2">
                  {c.concerns.map((concern, i) => (
                    <li
                      key={i}
                      className="flex items-center gap-2 rounded-xl border border-[#7B2D8E]/15 bg-[#7B2D8E]/[0.04] px-3 py-2.5 text-[11px] font-medium capitalize text-[#7B2D8E]"
                    >
                      <Check className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
                      {concern}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Notes */}
          {c.notes && (
            <div className="rounded-2xl border border-gray-200 bg-white p-5">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                <FileText className="h-4 w-4 text-[#7B2D8E]" />
                Your note
              </h2>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-gray-700">
                {c.notes}
              </p>
            </div>
          )}

          {/* Personalised AI Skin Analysis */}
          {c.analysis && (
            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
              <div className="border-b border-gray-100 bg-[#7B2D8E]/[0.04] px-5 py-4">
                <div className="flex items-center gap-2">
                  <ClipboardList className="h-4 w-4 text-[#7B2D8E]" />
                  <h2 className="text-sm font-semibold text-gray-900">
                    Your personalised skin analysis
                  </h2>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-gray-600 text-pretty">
                  {c.analysis.summary}
                </p>
              </div>

              <div className="space-y-6 p-5">
                {c.analysis.concerns?.length > 0 && (
                  <div>
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
                      What we noticed
                    </h3>
                    <div className="space-y-3">
                      {c.analysis.concerns.map((item, i) => (
                        <div key={i} className="border-l-2 border-[#7B2D8E]/30 pl-3">
                          <p className="text-sm font-medium text-gray-900">{item.title}</p>
                          <p className="text-sm leading-relaxed text-gray-600 text-pretty">
                            {item.insight}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {c.analysis.recommendations?.length > 0 && (
                  <div>
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
                      {getRecommendationsEyebrow(true)}
                    </h3>
                    <div className="space-y-3">
                      {c.analysis.recommendations.map((rec, i) => (
                        <div key={i} className="flex items-start gap-3">
                          <span className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-[#7B2D8E]/10 text-[#7B2D8E]">
                            <Check className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-gray-900">{rec.title}</p>
                            <p className="text-sm leading-relaxed text-gray-600 text-pretty">
                              {rec.reason}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {c.analysis.routineTips?.length > 0 && (
                  <div>
                    <h3 className="mb-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
                      While you wait
                    </h3>
                    <ul className="space-y-2">
                      {c.analysis.routineTips.map((tip, i) => (
                        <li key={i} className="flex items-start gap-2.5 text-sm text-gray-700">
                          <Lightbulb className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#7B2D8E]" />
                          <span className="leading-relaxed text-pretty">{tip}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {c.analysis.nextSteps && (
                  <div>
                    <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                      What happens next
                    </h3>
                    <p className="text-sm leading-relaxed text-gray-600 text-pretty">
                      {c.analysis.nextSteps}
                    </p>
                  </div>
                )}

                {c.analysis.disclaimer && (
                  <p className="border-t border-gray-100 pt-4 text-[11px] leading-relaxed text-gray-400 text-pretty">
                    {c.analysis.disclaimer}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Contact */}
          <div className="rounded-2xl border border-gray-200 bg-white p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
              <Phone className="h-4 w-4 text-[#7B2D8E]" aria-hidden="true" />
              Contact details
            </h2>
            <ul className="mt-2 divide-y divide-gray-100 text-sm text-gray-700">
              {[
                {
                  Icon: MapPin,
                  value: c.location ? LOCATION_LABELS[c.location] ?? c.location : null,
                },
                { Icon: Mail, value: c.email },
                { Icon: Phone, value: c.phone },
              ].map(
                ({ Icon, value }, i) =>
                  value && (
                    <li key={i} className="flex items-center gap-3 py-2.5 last:pb-0">
                      <span className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-xl bg-[#7B2D8E]/10 text-[#7B2D8E]">
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <span className="min-w-0 break-words">{value}</span>
                    </li>
                  ),
              )}
            </ul>
          </div>

          <p className="px-1 text-[11px] text-gray-400">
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
