'use client'

/**
 * /dashboard/consultations/[id]/responses
 *
 * Dedicated page for reading consultation responses and sending
 * follow-up messages for a consultation belonging to the signed-in customer.
 */

import * as React from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import useSWR from 'swr'
import { AlertTriangle, ArrowLeft, Loader2 } from 'lucide-react'
import { ConsultationStage } from '@/components/consultation/consultation-detail'
import { UserAvatar } from '@/components/shared/user-avatar'
import { branchLabel, parseAppointment } from '@/lib/consultation-when'
import {
  ConsultationConversation,
  type ConsultationConversationReply,
} from '@/components/consultation/consultation-conversation'

interface ConsultationDetail {
  id: string
  firstName: string | null
  lastName: string | null
  email: string
  location: string | null
  appointmentDate: string | null
  appointmentTime: string | null
  status: string
  createdAt: string
  customerAvatarUrl?: string | null
  replies?: ConsultationConversationReply[]
}

const fetcher = (u: string) =>
  fetch(u, { cache: 'no-store' }).then((r) => {
    if (!r.ok) throw new Error('Failed to load')
    return r.json()
  })

function fullName(c: ConsultationDetail): string {
  const composed = [c.firstName, c.lastName].filter(Boolean).join(' ').trim()
  return composed || c.email
}

export default function ConsultationResponsesPage() {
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
    fetch('/api/user/activity', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        referenceType: 'consultation',
        referenceId: c.id,
      }),
    }).catch(() => {})
  }, [c?.id])

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 pb-28 pt-6 sm:space-y-5 sm:px-6 sm:pb-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={id ? `/dashboard/consultations/${id}` : '/dashboard/consultations'}
          className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-[#7B2D8E]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to consultation details
        </Link>
        <Link
          href="/dashboard/consultations"
          className="text-sm text-gray-500 hover:text-[#7B2D8E]"
        >
          All consultations
        </Link>
      </div>

      {error && !data ? (
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#5A1D6A]/20 bg-[#5A1D6A]/[0.04] px-4 py-3.5">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#5A1D6A]" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#5A1D6A]">
              We couldn&apos;t load these responses
            </p>
            <p className="text-xs text-[#5A1D6A]/80">
              This consultation may have been removed, or you might not have access.
            </p>
          </div>
          <button
            type="button"
            onClick={() => mutate()}
            className="flex-shrink-0 rounded-lg bg-[#7B2D8E] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#5A1D6A]"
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
            eyebrow="Consultation responses"
            name={fullName(c)}
            avatar={
              <UserAvatar
                avatarUrl={c.customerAvatarUrl}
                firstName={c.firstName}
                lastName={c.lastName}
                sizePx={152}
                fallback={(fullName(c) || 'U').charAt(0).toUpperCase()}
                imgClassName="h-full w-full object-cover"
              />
            }
            status={c.status}
            when={parseAppointment(c.appointmentDate, c.appointmentTime)}
            branch={branchLabel(c.location)}
          />

          <ConsultationConversation
            replies={c.replies ?? []}
            status={c.status}
            replyEndpoint={`/api/user/consultations/${c.id}/reply`}
            customerLabel={c.firstName || 'You'}
            onReplySent={(reply) => {
              mutate(
                (current) =>
                  current
                    ? {
                        consultation: {
                          ...current.consultation,
                          replies: [...(current.consultation.replies ?? []), reply],
                        },
                      }
                    : current,
                false,
              )
            }}
          />
        </>
      )}
    </div>
  )
}
