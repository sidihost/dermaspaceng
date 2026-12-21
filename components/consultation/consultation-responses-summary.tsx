'use client'

/**
 * Consultation conversation preview.
 *
 * Shown on the member's consultation details page and the public tracking
 * page: the latest message in the thread and a link to the full
 * conversation, where replies are sent.
 *
 * Strict Dermaspace visual language:
 *   • Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac (#FAF6FB),
 *     flat white surfaces, and 1px hairline borders.
 *   • ZERO gradients, ZERO shadows (no ring-* either), ZERO Sparkles or Zap
 *     icons. Counts are quiet text, not pills.
 */

import Link from 'next/link'
import { ArrowRight, Paperclip } from 'lucide-react'
import { UserAvatar } from '@/components/shared/user-avatar'
import type { ConsultationConversationReply } from './consultation-conversation'

interface ConsultationResponsesSummaryProps {
  replies: ConsultationConversationReply[]
  href: string
  customerLabel?: string
}

function formatSnippetTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-NG', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'DS'
  return parts
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('')
}

export function ConsultationResponsesSummary({
  replies,
  href,
  customerLabel = 'You',
}: ConsultationResponsesSummaryProps) {
  const latestReply = replies.length > 0 ? replies[replies.length - 1] : null
  const teamReplyCount = replies.filter((r) => r.isStaff).length

  const ctaLabel =
    replies.length === 0
      ? 'Open conversation'
      : replies.length === 1
        ? 'View response'
        : 'View responses'

  const latestName = latestReply
    ? latestReply.isStaff
      ? latestReply.senderName || 'Dermaspace Team'
      : customerLabel
    : ''

  return (
    <section
      aria-label="Consultation responses summary"
      className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white"
    >
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-end sm:justify-between sm:p-8 sm:pb-6">
        <div className="min-w-0">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h2 className="font-serif text-xl font-semibold tracking-tight text-gray-900">
              Consultation responses
            </h2>
            {replies.length > 0 && (
              <span className="text-xs tabular-nums text-gray-400">
                {replies.length} {replies.length === 1 ? 'message' : 'messages'}
              </span>
            )}
          </div>
          <p className="mt-1 text-[13px] leading-relaxed text-gray-500 text-pretty">
            {teamReplyCount > 0
              ? 'Read guidance from our team and reply in the conversation.'
              : 'Our team will reply here. You can also send them a message.'}
          </p>
        </div>

        <Link
          href={href}
          className="group inline-flex w-full flex-shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#7B2D8E] px-5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]/40 sm:w-auto"
        >
          {ctaLabel}
          <ArrowRight
            className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-0.5"
            strokeWidth={1.5}
            aria-hidden="true"
          />
        </Link>
      </div>

      {latestReply ? (
        <Link
          href={href}
          className="flex gap-3.5 border-t border-gray-100 px-5 py-5 transition-colors hover:bg-[#FAF6FB] sm:px-8"
        >
          <span
            className={
              latestReply.isStaff
                ? 'flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#7B2D8E]/15 bg-[#FAF6FB] text-[11px] font-semibold text-[#7B2D8E]'
                : 'flex h-9 w-9 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#7B2D8E] text-[11px] font-semibold text-white'
            }
          >
            <UserAvatar
              avatarUrl={latestReply.senderAvatarUrl}
              sizePx={72}
              fallback={initialsOf(latestName)}
              imgClassName="h-full w-full object-cover"
            />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <p className="text-[13px] text-gray-900">
                <span className="font-medium">{latestName}</span>
                <span className="text-gray-400">
                  {latestReply.isStaff ? ' · Dermaspace team' : ' · You'}
                </span>
              </p>
              {latestReply.createdAt && (
                <span className="text-xs tabular-nums text-gray-400">
                  {formatSnippetTime(latestReply.createdAt)}
                </span>
              )}
            </div>
            {latestReply.message ? (
              <p className="mt-1.5 line-clamp-2 text-[15px] leading-7 text-gray-700">
                {latestReply.message}
              </p>
            ) : (
              <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] text-gray-500">
                <Paperclip className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                Attachment shared. Open responses to view.
              </p>
            )}
          </div>
        </Link>
      ) : (
        <div className="flex items-center gap-3 border-t border-gray-100 bg-[#FAF6FB] px-5 py-4 text-[13px] text-gray-500 sm:px-8">
          <span className="h-1.5 w-1.5 flex-shrink-0 rounded-full border border-[#7B2D8E]" aria-hidden="true" />
          No messages yet. You will see the team&apos;s first reply here.
        </div>
      )}
    </section>
  )
}
