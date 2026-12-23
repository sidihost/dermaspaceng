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
import { AlertTriangle, ArrowLeft, Check, Loader2 } from "lucide-react"
import { ConsultationProgress, ConsultationRequest, ConsultationStage } from "@/components/consultation/consultation-detail"
import { DetailField, DetailPanel } from "@/components/shared/detail-page"
import { branchLabel, parseAppointment } from "@/lib/consultation-when"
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

const fetcher = (u: string) =>
  fetch(u).then((r) => {
    if (!r.ok) throw new Error("Failed to load")
    return r.json()
  })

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
  const when = parseAppointment(c?.appointmentDate, c?.appointmentTime)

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
    <div className="mx-auto max-w-4xl space-y-4 p-4 pb-24 text-gray-900 sm:p-6 sm:pb-12 [--primary:var(--derma-purple)]">
      <Link
        href="/dashboard/consultations"
        className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" />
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
          <ConsultationStage
            role="customer"
            eyebrow="Consultation request"
            showAppointmentLabel
            name={fullName(c)}
            avatar={
              <UserAvatar
                avatarUrl={c.customerAvatarUrl}
                firstName={c.firstName}
                lastName={c.lastName}
                sizePx={152}
                alt={fullName(c)}
                fallback={(fullName(c) || "U").charAt(0).toUpperCase()}
                imgClassName="h-full w-full object-cover"
              />
            }
            status={c.status}
            when={when}
            branch={branchLabel(c.location)}
          />

          <ConsultationProgress role="customer" status={c.status} createdAt={c.createdAt} when={when} />

          <ConsultationResponsesSummary
            replies={c.replies ?? []}
            href={`/dashboard/consultations/${c.id}/responses`}
            customerLabel={c.firstName || "You"}
          />

          <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-4 sm:space-y-5">
              <ConsultationRequest
                title="Your note"
                concerns={c.concerns.length ? c.concerns : c.concernType ? [c.concernType] : []}
                note={c.notes}
              />

              {c.analysis && (
                <DetailPanel title="Your personalised skin analysis">
                  <p className="text-sm leading-relaxed text-gray-700 text-pretty">{c.analysis.summary}</p>

                  <AnalysisList title="What we noticed" items={(c.analysis.concerns ?? []).map((i) => [i.title, i.insight])} />
                  <AnalysisList title={getRecommendationsEyebrow(true)} items={(c.analysis.recommendations ?? []).map((i) => [i.title, i.reason])} />

                  {c.analysis.routineTips?.length > 0 && (
                    <div className="mt-4 border-t border-gray-100 pt-4">
                      <h3 className="text-sm font-semibold text-gray-900">While you wait</h3>
                      <ul className="mt-2.5 space-y-2">
                        {c.analysis.routineTips.map((tip) => (
                          <li key={tip} className="flex gap-2.5 text-sm leading-relaxed text-gray-600">
                            <Check className="mt-1 h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                            {tip}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {c.analysis.nextSteps && (
                    <div className="mt-4 border-t border-gray-100 pt-4">
                      <h3 className="text-sm font-semibold text-gray-900">What happens next</h3>
                      <p className="mt-1.5 text-sm leading-relaxed text-gray-600 text-pretty">{c.analysis.nextSteps}</p>
                    </div>
                  )}

                  {c.analysis.disclaimer && (
                    <p className="mt-4 text-xs leading-relaxed text-gray-500 text-pretty">{c.analysis.disclaimer}</p>
                  )}
                </DetailPanel>
              )}
            </div>

            <DetailPanel title="Contact details">
              <dl>
                <DetailField label="Email">{c.email}</DetailField>
                <DetailField label="Phone">{c.phone}</DetailField>
                <DetailField label="Branch">{branchLabel(c.location)}</DetailField>
              </dl>
            </DetailPanel>
          </div>
        </>
      )}
    </div>
  )
}

function AnalysisList({ title, items }: { title: string; items: [string, string][] }) {
  if (!items.length) return null
  return (
    <div className="mt-4 border-t border-gray-100 pt-4">
      <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
      <dl className="mt-2.5 space-y-3">
        {items.map(([name, text]) => (
          <div key={name}>
            <dt className="text-sm font-medium text-gray-900">{name}</dt>
            <dd className="mt-0.5 text-sm leading-relaxed text-gray-600 text-pretty">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
