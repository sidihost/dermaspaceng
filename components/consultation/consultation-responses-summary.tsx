'use client'

import Link from 'next/link'
import { ArrowRight, MailOpen } from 'lucide-react'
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

export function ConsultationResponsesSummary({
  replies,
  href,
  customerLabel = 'You',
}: ConsultationResponsesSummaryProps) {
  const latestReply = replies.length > 0 ? replies[replies.length - 1] : null
  const teamReplyCount = replies.filter((r) => r.isStaff).length

  const ctaLabel =
    replies.length === 0
      ? 'Send a message'
      : 'Open messages'

  return (
    <section
      aria-label="Consultation responses summary"
      className="rounded-3xl border border-gray-200 bg-white p-5 sm:p-7"
    >
      <div className="flex flex-col gap-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold tracking-tight text-gray-900">
                Messages
              </h2>
              {replies.length > 0 && (
                <span className="text-sm tabular-nums text-gray-500">
                  {replies.length} {replies.length === 1 ? 'message' : 'messages'}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm leading-relaxed text-gray-500 text-pretty">
              {teamReplyCount > 0
                ? 'Read our guidance and reply to the team.'
                : 'Nothing yet. You can add a message while you wait.'}
            </p>
          </div>
        </div>

        <Link
          href={href}
          className="inline-flex w-full sm:w-auto flex-shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#7B2D8E] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A]"
        >
          <MailOpen className="h-3.5 w-3.5" aria-hidden="true" />
          {ctaLabel}
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {latestReply && (
        <div className="mt-4 rounded-xl border border-[#7B2D8E]/15 bg-[#7B2D8E]/[0.04] px-4 py-3">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-semibold text-[#7B2D8E]">
              {latestReply.isStaff
                ? latestReply.senderName || 'Dermaspace Team'
                : customerLabel}
            </span>
            {latestReply.createdAt && (
              <span className="text-gray-400">
                {formatSnippetTime(latestReply.createdAt)}
              </span>
            )}
          </div>
          {latestReply.message ? (
            <p className="line-clamp-2 text-sm leading-relaxed text-gray-700">
              {latestReply.message}
            </p>
          ) : (
            <p className="text-xs text-gray-500">
              Attachment shared. Open the messages to view it.
            </p>
          )}
        </div>
      )}
    </section>
  )
}
