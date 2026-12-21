'use client'

/**
 * /dashboard/consultations/[id]/responses
 *
 * Dedicated page for reading consultation responses and sending
 * follow-up messages for a consultation belonging to the signed-in customer.
 *
 * Strict Dermaspace visual language:
 *   • Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac (#FAF6FB),
 *     flat white surfaces, and 1px hairline borders.
 *   • ZERO gradients, ZERO shadows (no ring-* either), ZERO Sparkles or
 *     Zap icons. Status is plain text with a small dot, never a pill.
 *   • Playfair Display (font-serif) for display moments, Lexend Deca for UI.
 */

import * as React from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import useSWR from 'swr'
import { ArrowLeft, Calendar, MapPin, RotateCw } from 'lucide-react'
import {
  ConsultationConversation,
  type ConsultationConversationReply,
} from '@/components/consultation/consultation-conversation'
import { CrescentWingLineArt } from '@/components/consultation/crescent-wing-line-art'
import { ConsultationStatusText } from '@/components/consultation/consultation-status'
import { cn } from '@/lib/utils'

interface ConsultationDetail {
  id: string
  firstName: string | null
  lastName: string | null
  email: string
  location: string | null
  appointmentDate: string | null
  appointmentTime: string | null
  concernType?: string | null
  status: string
  createdAt: string
  replies?: ConsultationConversationReply[]
}

const LOCATION_LABELS: Record<string, string> = {
  vi: 'Victoria Island',
  ikoyi: 'Ikoyi',
}

const CARD = 'rounded-2xl border border-gray-200/80 bg-white'
const ENTER =
  'motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 motion-safe:fill-mode-both'

const fetcher = (u: string) =>
  fetch(u, { cache: 'no-store' }).then((r) => {
    if (!r.ok) throw new Error('Failed to load')
    return r.json()
  })

function formatShortAppointment(date: string | null, time: string | null): string {
  if (!date) return 'Awaiting confirmation'
  const long = new Date(`${date}T00:00:00`).toLocaleDateString('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
  return time ? `${long} at ${time}` : long
}

function fullName(c: ConsultationDetail): string {
  const composed = [c.firstName, c.lastName].filter(Boolean).join(' ').trim()
  return composed || c.email
}

function consultationTitle(c: ConsultationDetail): string {
  const type = c.concernType?.trim()
  return type ? `${type.charAt(0).toUpperCase()}${type.slice(1)} consultation` : 'Skin consultation'
}

const linkCls =
  'inline-flex items-center gap-2 rounded-full py-1 text-[13px] text-gray-500 transition-colors hover:text-[#7B2D8E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]/40'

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
    <div className="mx-auto max-w-3xl space-y-5 px-4 pb-28 pt-5 sm:pb-16 sm:space-y-6 sm:px-6 sm:pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={id ? `/dashboard/consultations/${id}` : '/dashboard/consultations'}
          className={cn(linkCls, 'group')}
        >
          <ArrowLeft
            className="h-4 w-4 transition-transform motion-safe:group-hover:-translate-x-0.5"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          Back to consultation details
        </Link>
        <Link href="/dashboard/consultations" className={linkCls}>
          All consultations
        </Link>
      </div>

      {error && !data ? (
        <div className={cn(CARD, 'px-6 py-14 text-center sm:py-16', ENTER)} role="alert">
          <CrescentWingLineArt className="mx-auto h-16 w-16 text-[#7B2D8E]/50" />
          <h1 className="mt-5 font-serif text-2xl font-semibold tracking-tight text-gray-900">
            We couldn&apos;t load these responses
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-gray-500">
            This consultation may have been removed, or you might not have access.
          </p>
          <button
            type="button"
            onClick={() => mutate()}
            className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#7B2D8E] px-5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]/40"
          >
            <RotateCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            Retry
          </button>
        </div>
      ) : isLoading || !c ? (
        <div className="space-y-5" aria-busy="true">
          <span className="sr-only">Loading responses</span>
          {[0, 1].map((i) => (
            <div key={i} className={cn(CARD, 'space-y-3 p-5 sm:p-8', i === 1 && 'h-72')}>
              <div className="h-3 w-24 rounded-full bg-[#7B2D8E]/[0.07] motion-safe:animate-pulse" />
              <div className="h-6 w-1/2 rounded-full bg-[#7B2D8E]/[0.07] motion-safe:animate-pulse" />
              <div className="h-3 w-2/5 rounded-full bg-[#7B2D8E]/[0.07] motion-safe:animate-pulse" />
            </div>
          ))}
        </div>
      ) : (
        <>
          <header className={cn(CARD, 'relative overflow-hidden px-5 py-6 sm:px-8 sm:py-7', ENTER)}>
            <CrescentWingLineArt className="pointer-events-none absolute -right-8 -top-10 h-44 w-44 text-[#7B2D8E]/[0.12] sm:-right-4 sm:h-52 sm:w-52" />
            <div className="relative">
              <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#7B2D8E]">
                Consultation responses
              </p>
              <h1 className="mt-2 font-serif text-[28px] font-semibold leading-[1.15] tracking-tight text-gray-900 sm:text-[32px]">
                {consultationTitle(c)}
              </h1>
              <p className="mt-1.5 text-[13px] text-gray-500">{fullName(c)}</p>

              <ConsultationStatusText status={c.status} className="mt-4" />

              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-gray-100 pt-4 text-[13px] text-gray-700">
                <span className="inline-flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-[#7B2D8E]/70" strokeWidth={1.5} aria-hidden="true" />
                  {formatShortAppointment(c.appointmentDate, c.appointmentTime)}
                </span>
                {c.location && (
                  <span className="inline-flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-[#7B2D8E]/70" strokeWidth={1.5} aria-hidden="true" />
                    {LOCATION_LABELS[c.location] ?? c.location}
                  </span>
                )}
              </div>
            </div>
          </header>

          <div className={ENTER}>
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
          </div>
        </>
      )}
    </div>
  )
}
