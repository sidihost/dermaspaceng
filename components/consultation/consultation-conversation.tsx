'use client'

/**
 * Consultation conversation: the thread between a member and the
 * Dermaspace team, plus the reply box.
 *
 * Used on the member's responses page and the public tracking responses
 * page. Posts `{ message }` to `replyEndpoint`, unchanged.
 *
 * Strict Dermaspace visual language:
 *   • Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac (#FAF6FB),
 *     flat white surfaces, and 1px hairline borders.
 *   • ZERO gradients, ZERO shadows (no ring-*: focus uses outline), ZERO
 *     Sparkles or Zap icons. No pills: roles and counts are quiet text.
 *   • Motion: new messages fade in, off for reduced motion.
 */

import { Fragment, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowRight, Loader2, Send } from 'lucide-react'
import { AttachmentList } from '@/components/shared/attachment-list'
import { UserAvatar } from '@/components/shared/user-avatar'
import { CrescentWingLineArt } from '@/components/consultation/crescent-wing-line-art'
import type { ReplyAttachment } from '@/lib/attachments'

export interface ConsultationConversationReply {
  id: string
  message: string
  isStaff: boolean
  senderName: string
  senderAvatarUrl?: string | null
  attachments?: ReplyAttachment[] | null
  createdAt: string
}

interface ConsultationConversationProps {
  replies: ConsultationConversationReply[]
  status: string
  replyEndpoint: string
  onReplySent?: (reply: ConsultationConversationReply) => void
  customerLabel?: string
  emptyTitle?: string
  emptyDescription?: string
}

const MAX_LENGTH = 2000

function formatReplyTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString('en-NG', {
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return ''
  }
}

function dayKey(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toDateString()
}

function formatDay(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long' })
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'DS'
  return parts
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join('')
}

const ENTER =
  'motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:duration-300'

export function ConsultationConversation({
  replies,
  status,
  replyEndpoint,
  onReplySent,
  customerLabel = 'You',
  emptyTitle = 'No team responses yet',
  emptyDescription = 'When our consultation team reviews your request or shares preparation guidance, their responses will appear right here.',
}: ConsultationConversationProps) {
  const [message, setMessage] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sentNotice, setSentNotice] = useState(false)

  const isCancelled = status === 'cancelled'

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = message.trim()
    if (!trimmed || sending || isCancelled) return

    setSending(true)
    setError(null)
    setSentNotice(false)

    try {
      const res = await fetch(replyEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(json.error || 'Could not send your response. Please try again.')
        return
      }
      setMessage('')
      setSentNotice(true)
      if (json.reply && onReplySent) {
        onReplySent(json.reply as ConsultationConversationReply)
      }
    } catch {
      setError('Connection error while sending your response. Please try again.')
    } finally {
      setSending(false)
    }
  }

  return (
    <section
      aria-label="Consultation conversation"
      className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white"
    >
      <div className="border-b border-gray-100 px-5 py-5 sm:px-8 sm:py-6">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="font-serif text-xl font-semibold tracking-tight text-gray-900">
            Responses
          </h2>
          {replies.length > 0 && (
            <span className="text-xs tabular-nums text-gray-400">
              {replies.length} {replies.length === 1 ? 'message' : 'messages'}
            </span>
          )}
        </div>
        <p className="mt-1 text-[13px] leading-relaxed text-gray-500 text-pretty">
          Consultation responses from the Dermaspace team and your follow-ups.
        </p>
      </div>

      {replies.length === 0 ? (
        <div className="px-6 py-12 text-center sm:py-14">
          <CrescentWingLineArt className="mx-auto h-14 w-14 text-[#7B2D8E]/45" />
          <p className="mt-4 font-serif text-lg font-semibold text-gray-900">{emptyTitle}</p>
          <p className="mx-auto mt-1.5 max-w-sm text-[13px] leading-6 text-gray-500 text-pretty">
            {emptyDescription}
          </p>
        </div>
      ) : (
        <ol className="space-y-6 px-5 py-6 sm:px-8 sm:py-8">
          {replies.map((reply, i) => {
            const time = formatReplyTime(reply.createdAt)
            const showDay = i === 0 || dayKey(reply.createdAt) !== dayKey(replies[i - 1].createdAt)
            const day = showDay ? formatDay(reply.createdAt) : ''
            const name = reply.isStaff ? reply.senderName || 'Dermaspace Team' : customerLabel

            return (
              <Fragment key={reply.id}>
                {day && (
                  <li aria-hidden="true" className="flex items-center gap-4 pt-1 first:pt-0">
                    <span className="h-px flex-1 bg-gray-100" />
                    <span className="text-xs text-gray-400">{day}</span>
                    <span className="h-px flex-1 bg-gray-100" />
                  </li>
                )}
                {reply.isStaff ? (
                  <li className={`flex max-w-[94%] gap-3 sm:max-w-[82%] ${ENTER}`}>
                    <span className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#7B2D8E]/15 bg-[#FAF6FB] text-[11px] font-semibold text-[#7B2D8E]">
                      <UserAvatar
                        avatarUrl={reply.senderAvatarUrl}
                        sizePx={64}
                        fallback={initialsOf(reply.senderName)}
                        imgClassName="h-full w-full object-cover"
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="mb-1.5 flex flex-wrap items-baseline gap-x-2 text-[13px]">
                        <span className="font-medium text-gray-900">{name}</span>
                        <span className="text-[#7B2D8E]">Dermaspace Team</span>
                        {time && <span className="text-xs tabular-nums text-gray-400">{time}</span>}
                      </p>
                      <div className="rounded-2xl rounded-tl-md border border-[#7B2D8E]/12 bg-[#FAF6FB] px-4 py-3 sm:px-5 sm:py-3.5">
                        {reply.message && (
                          <p className="whitespace-pre-wrap text-[15px] leading-[1.7] text-gray-800">
                            {reply.message}
                          </p>
                        )}
                        <AttachmentList attachments={reply.attachments} tone="light" />
                      </div>
                    </div>
                  </li>
                ) : (
                  <li className={`ml-auto flex max-w-[94%] flex-row-reverse gap-3 sm:max-w-[82%] ${ENTER}`}>
                    <span className="mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#7B2D8E] text-[11px] font-semibold text-white">
                      <UserAvatar
                        avatarUrl={reply.senderAvatarUrl}
                        sizePx={64}
                        fallback={initialsOf(reply.senderName || customerLabel)}
                        imgClassName="h-full w-full object-cover"
                      />
                    </span>
                    <div className="flex min-w-0 flex-col items-end">
                      <p className="mb-1.5 flex flex-wrap items-baseline justify-end gap-x-2 text-[13px]">
                        {time && <span className="text-xs tabular-nums text-gray-400">{time}</span>}
                        <span className="font-medium text-gray-900">{name}</span>
                      </p>
                      <div className="max-w-full rounded-2xl rounded-tr-md bg-[#7B2D8E] px-4 py-3 text-white sm:px-5 sm:py-3.5">
                        {reply.message && (
                          <p className="whitespace-pre-wrap text-[15px] leading-[1.7]">{reply.message}</p>
                        )}
                        <AttachmentList attachments={reply.attachments} tone="dark" />
                      </div>
                    </div>
                  </li>
                )}
              </Fragment>
            )
          })}
        </ol>
      )}

      <div className="border-t border-gray-100 bg-[#FAF6FB] px-5 py-5 sm:px-8 sm:py-6">
        {isCancelled ? (
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-[15px] font-medium text-gray-900">This consultation was cancelled</p>
              <p className="mt-0.5 text-[13px] leading-relaxed text-gray-500">
                Book a new slot if you&apos;d like to speak with a specialist.
              </p>
            </div>
            <Link
              href="/consultation"
              className="group inline-flex w-full flex-shrink-0 items-center justify-center gap-2 rounded-full bg-[#7B2D8E] px-5 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]/40 sm:w-auto"
            >
              Book a new consultation
              <ArrowRight
                className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-0.5"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <label
              htmlFor="consultation-reply-input"
              className="block text-[13px] font-medium text-gray-900"
            >
              Send a response to our team
            </label>
            <div className="mt-2.5 rounded-2xl border border-gray-200 bg-white transition-colors focus-within:border-[#7B2D8E]/60 focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-[#7B2D8E]/15">
              <textarea
                id="consultation-reply-input"
                value={message}
                onChange={(e) => {
                  setMessage(e.target.value)
                  if (error) setError(null)
                  if (sentNotice) setSentNotice(false)
                }}
                rows={3}
                maxLength={MAX_LENGTH}
                placeholder="Ask a question, share an update, or confirm your arrival time…"
                className="block w-full resize-none rounded-t-2xl border-0 bg-transparent px-4 pb-2 pt-3.5 text-[15px] leading-7 text-gray-900 placeholder:text-gray-400 focus:outline-none"
              />
              <div className="flex items-center justify-between gap-3 px-3 pb-3 pl-4">
                <span className="text-xs tabular-nums text-gray-400" aria-live="off">
                  {message.length > 0 ? `${message.length} / ${MAX_LENGTH}` : ''}
                </span>
                <button
                  type="submit"
                  disabled={sending || !message.trim()}
                  className="inline-flex flex-shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#7B2D8E] px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]/40 disabled:cursor-not-allowed disabled:bg-[#7B2D8E]/35"
                >
                  {sending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                      Sending…
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
                      Send response
                    </>
                  )}
                </button>
              </div>
            </div>
            {error && (
              <p
                role="alert"
                className="mt-3 rounded-xl border border-[#5A1D6A]/20 bg-white px-3.5 py-2.5 text-[13px] text-[#5A1D6A]"
              >
                {error}
              </p>
            )}
            {sentNotice && !error && (
              <p role="status" className="mt-3 inline-flex items-center gap-2 text-[13px] text-[#7B2D8E]">
                <span className="h-1.5 w-1.5 rounded-full bg-[#7B2D8E]" aria-hidden="true" />
                Response sent. Our consultation team has been notified.
              </p>
            )}
            <p className="mt-3 text-xs text-gray-400">
              Responses are shared privately with the Dermaspace team.
            </p>
          </form>
        )}
      </div>
    </section>
  )
}
