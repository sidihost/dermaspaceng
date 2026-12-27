'use client'

import { useState, useEffect, useRef } from 'react'
import { useRouter, useParams } from 'next/navigation'
import Link from 'next/link'
import Header from '@/components/layout/header'
import Footer from '@/components/layout/footer'
import { AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, Copy, Loader2, Lock, Send } from 'lucide-react'
import { playSound } from '@/lib/notification-sound'
import { resolveAdminAvatar, STAFF_DEFAULT_AVATAR } from '@/lib/admin-avatars'
import { ConversationThread, CountHeading, CustomerLetter, formatDay, formatTime } from '@/components/support/ticket-case'
import {
  Lotus,
  PlumPanel,
  priorityLabel,
  PriorityPetals,
  StatusJourney,
  TearLine,
} from '@/components/support/ticket-ornaments'
import { scallopEdge } from '@/components/membership/membership-ornaments'
import { TicketReviewPrompt } from '@/components/support/ticket-review-prompt'
import { AttachmentList } from '@/components/shared/attachment-list'
import { AttachmentComposer } from '@/components/shared/attachment-composer'
import type { ReplyAttachment } from '@/lib/attachments'
import { clearCachedUser } from '@/lib/auth-cache'
import { UserAvatar as SharedUserAvatar } from '@/components/shared/user-avatar'

interface UserData {
  id: string
  firstName: string
  lastName: string
  email: string
  avatarUrl?: string | null
}

const initialsFor = (name: string) =>
  (name.match(/\b\w/g) || []).join('').slice(0, 2).toUpperCase()

interface TicketResponse {
  id: number
  message: string
  is_staff: boolean
  created_at: string
  staff_name?: string
  // Surfaced by `/api/tickets/[ticketId]` so the thread can render
  // the actual admin/staff portrait instead of a Headphones icon.
  // `staff_avatar_url` is whatever the admin uploaded (or chose from
  // the team avatar picker); `staff_role` lets us pick the right
  // role-specific default when no upload exists.
  staff_avatar_url?: string | null
  staff_role?: string | null
  staff_gender?: string | null
  /** File attachments uploaded with this response (images / PDFs). */
  attachments?: ReplyAttachment[] | null
}

interface TicketDetail {
  id: number
  ticket_id: string
  category: string
  subject: string
  message: string
  status: 'open' | 'in_progress' | 'resolved' | 'closed'
  // 'medium' when the customer filed it, 'normal' once the team resets it.
  priority: 'low' | 'medium' | 'normal' | 'high' | 'urgent'
  created_at: string
  updated_at: string
  attachments?: ReplyAttachment[] | null
  responses: TicketResponse[]
}

// The headline under the lotus: what is happening with this ticket now.
const STATUS_STORY = {
  open: {
    headline: "We've got your ticket",
    detail:
      'Our team has been alerted. Replies arrive here and by email.',
  },
  in_progress: {
    headline: 'Working on it now',
    detail:
      "An agent has picked this up. Their reply will land below.",
  },
  resolved: {
    headline: 'All sorted',
    detail:
      "We've marked this ticket as resolved. Something still off? Rate it below or open a new ticket.",
  },
  closed: {
    headline: 'This ticket is closed',
    detail:
      "It's wrapped up and locked. Tell us how we did below.",
  },
} as const

const CATEGORY_LABELS: Record<string, string> = {
  booking: 'Booking Inquiry',
  treatment: 'Treatment Questions',
  account: 'Account Help',
  payment: 'Payment/Billing',
  feedback: 'Feedback',
  other: 'Other'
}

export default function TicketDetailPage() {
  const router = useRouter()
  const params = useParams()
  const ticketId = params.ticketId as string
  
  const [isLoading, setIsLoading] = useState(true)
  const [user, setUser] = useState<UserData | null>(null)
  const [ticket, setTicket] = useState<TicketDetail | null>(null)
  const [reply, setReply] = useState('')
  const [replyAttachments, setReplyAttachments] = useState<ReplyAttachment[]>([])
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [idCopied, setIdCopied] = useState(false)
  // Track the highest-seen staff response id so we only chime on genuinely new ones
  const lastStaffResponseIdRef = useRef<number | null>(null)

  useEffect(() => {
    let cancelled = false

    const init = async () => {
      try {
        const reqOpts: RequestInit = { credentials: 'include', cache: 'no-store' }
        const returnPath = `/dashboard/support/${encodeURIComponent(ticketId)}`
        // Check auth
        const authRes = await fetch('/api/auth/me', reqOpts)
        if (authRes.status === 401) {
          clearCachedUser()
          router.replace(`/signin?redirect=${encodeURIComponent(returnPath)}`)
          return
        }
        if (!authRes.ok) {
          return
        }
        const authData = await authRes.json()
        if (cancelled) return
        if (!authData?.user) {
          clearCachedUser()
          router.replace(`/signin?redirect=${encodeURIComponent(returnPath)}`)
          return
        }
        setUser(authData.user)

        // Fetch ticket details
        const ticketRes = await fetch(`/api/tickets/${ticketId}`, reqOpts)
        if (!ticketRes.ok) {
          router.push('/dashboard/support')
          return
        }
        const ticketData = await ticketRes.json()
        if (cancelled) return
        setTicket(ticketData.ticket)

        // Seed the baseline so initial load doesn't chime
        const staffResponses = (ticketData.ticket.responses as TicketResponse[]).filter(r => r.is_staff)
        if (staffResponses.length > 0) {
          lastStaffResponseIdRef.current = Math.max(...staffResponses.map(r => r.id))
        }

        // Mark any unread "new admin reply" notifications for this ticket
        // as read now that the user has opened the thread. This clears the
        // badge on /dashboard/support and the dashboard sidebar.
        try {
          await fetch('/api/user/activity', {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              referenceType: 'ticket',
              referenceId: ticketData.ticket.id,
            }),
          })
        } catch {
          /* non-blocking */
        }
      } catch {
        router.push('/dashboard/support')
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }
    init()

    // Poll every 15s for new staff replies while the tab is visible
    const pollForStaffReply = async () => {
      if (cancelled || typeof document === 'undefined' || document.hidden) return
      try {
        const res = await fetch(`/api/tickets/${ticketId}`)
        if (!res.ok) return
        const data = await res.json()
        if (cancelled) return
        const responses = data.ticket?.responses as TicketResponse[] | undefined
        if (!responses) return

        const staffResponses = responses.filter(r => r.is_staff)
        const maxStaffId = staffResponses.length > 0
          ? Math.max(...staffResponses.map(r => r.id))
          : null

        const prevId = lastStaffResponseIdRef.current
        if (maxStaffId !== null && (prevId === null || maxStaffId > prevId)) {
          // Only chime if we had a baseline already (don't chime on first hydrate)
          if (prevId !== null) playSound('receive')
          lastStaffResponseIdRef.current = maxStaffId
          setTicket(data.ticket)
          // User is actively looking at the thread — mark the reply read
          // so the badge on the list view also clears.
          if (prevId !== null) {
            try {
              await fetch('/api/user/activity', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  referenceType: 'ticket',
                  referenceId: data.ticket.id,
                }),
              })
            } catch {
              /* non-blocking */
            }
          }
        }
      } catch {
        /* ignore polling errors */
      }
    }

    const interval = setInterval(pollForStaffReply, 15000)

    return () => {
      cancelled = true
      clearInterval(interval)
    }
  }, [router, ticketId])

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault()
    if ((!reply.trim() && replyAttachments.length === 0) || isSending) return

    // Optimistic insertion.
    //
    // Previously the user sent a reply, stared at a spinner, and only
    // saw their message appear *after* the POST returned. On a flaky
    // connection that made the whole flow feel broken — the message
    // had "disappeared". Now we render the reply into the conversation
    // the instant they hit Send, using a negative temp id so it can't
    // collide with any real server id. If the POST fails we roll the
    // row back out and restore the draft text so nothing is lost.
    const draft = reply.trim()
    const draftAttachments = replyAttachments
    const tempId = -Date.now()
    const optimistic: TicketResponse = {
      id: tempId,
      message: draft,
      is_staff: false,
      created_at: new Date().toISOString(),
      attachments: draftAttachments,
    }

    setIsSending(true)
    setError('')
    setSuccess('')
    setReply('')
    setReplyAttachments([])
    setTicket(prev =>
      prev ? { ...prev, responses: [...prev.responses, optimistic] } : null,
    )

    try {
      const res = await fetch(`/api/tickets/${ticketId}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: draft, attachments: draftAttachments })
      })

      if (!res.ok) {
        throw new Error('Failed to send reply')
      }

      const data = await res.json()

      // Replace the optimistic row with the real server-side row so the
      // id, timestamp and any server-normalized fields are authoritative.
      setTicket(prev =>
        prev
          ? {
              ...prev,
              responses: prev.responses.map(r =>
                r.id === tempId ? data.response : r,
              ),
            }
          : null,
      )

      setSuccess('Your reply has been sent successfully.')
      playSound('send')
      setTimeout(() => setSuccess(''), 3000)
    } catch {
      // Roll back: remove the optimistic row and put the draft back in
      // the textarea so the user doesn't have to retype.
      setTicket(prev =>
        prev
          ? {
              ...prev,
              responses: prev.responses.filter(r => r.id !== tempId),
            }
          : null,
      )
      setReply(draft)
      setError('Failed to send your reply. Please try again.')
    } finally {
      setIsSending(false)
    }
  }

  const copyTicketId = async () => {
    if (!ticket) return
    try {
      await navigator.clipboard.writeText(ticket.ticket_id)
      setIdCopied(true)
      setTimeout(() => setIdCopied(false), 2000)
    } catch {
      /* The number stays on screen to copy by hand. */
    }
  }

  if (isLoading) {
    return (
      <>
        <Header />
        <main className="bg-gray-50 pt-2">
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-8 h-8 animate-spin text-[#7B2D8E]" />
          </div>
        </main>
        <Footer />
      </>
    )
  }

  if (!ticket) {
    return (
      <>
        <Header />
        <main className="bg-gray-50 pt-2 pb-4">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center py-12">
            <p className="text-gray-500">Ticket not found</p>
            <Link href="/dashboard/support" className="text-[#7B2D8E] hover:underline mt-2 inline-block">
              Back to Support
            </Link>
          </div>
        </main>
        <Footer />
      </>
    )
  }

  const isTicketClosed = ticket.status === 'closed' || ticket.status === 'resolved'
  const story = STATUS_STORY[ticket.status]
  const customerName = `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'You'

  return (
    <>
      <Header />
      <main className="bg-gray-50 pt-2 pb-8">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <Link
              href="/dashboard/support"
              className="inline-flex min-h-11 items-center gap-1.5 text-sm text-gray-600 transition-colors hover:text-[var(--derma-purple)]"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to support
            </Link>
            <button
              type="button"
              onClick={copyTicketId}
              aria-label={`Copy ticket number ${ticket.ticket_id}`}
              className="inline-flex min-h-11 min-w-0 items-center gap-1.5 text-xs font-semibold text-[var(--derma-purple)] focus-visible:outline-2 focus-visible:outline-[var(--derma-purple)]"
            >
              <span className="truncate">{ticket.ticket_id}</span>
              {idCopied ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Copy className="h-3.5 w-3.5 shrink-0" />}
            </button>
          </div>

          <section className="overflow-hidden rounded-2xl border border-[#E4D3EC] bg-white">
            <PlumPanel>
              <div className="flex items-center gap-4 px-4 pb-6 pt-4 sm:gap-5 sm:px-6">
                <Lotus status={ticket.status} tone="white" className="w-[72px] shrink-0 sm:w-20" />
                <div className="min-w-0">
                  <p className="text-lg font-semibold leading-snug sm:text-xl">{story.headline}</p>
                  <p className="mt-0.5 text-pretty text-[13px] leading-snug text-[#F1E6F5]">{story.detail}</p>
                </div>
              </div>
              <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-2" style={scallopEdge('#FFFFFF', 16)} />
            </PlumPanel>

            <div className="px-4 pb-6 pt-3 sm:px-6">
              <h1 className="break-words text-lg font-semibold leading-snug text-gray-900">{ticket.subject}</h1>
              <p className="mt-1 text-xs text-gray-600">
                Sent {formatDay(ticket.created_at)} at {formatTime(ticket.created_at)}
              </p>
              <StatusJourney status={ticket.status} className="-mx-3 mt-5 sm:mx-auto sm:max-w-lg" />
            </div>

            <div className="relative bg-[#F7F1FA]">
              <TearLine pageClassName="bg-gray-50" />
              <dl className="grid grid-cols-3 divide-x divide-[#E4D3EC] px-2 py-4 text-center">
                <div className="px-2">
                  <dt className="text-xs text-gray-600">About</dt>
                  <dd className="mt-1 break-words text-xs font-semibold leading-snug text-gray-900 sm:text-sm">
                    {CATEGORY_LABELS[ticket.category] || ticket.category}
                  </dd>
                </div>
                <div className="px-2">
                  <dt className="text-xs text-gray-600">Priority</dt>
                  <dd className="mt-1 flex items-center justify-center gap-1.5 text-xs font-semibold leading-snug text-gray-900 sm:text-sm">
                    <PriorityPetals priority={ticket.priority} className="h-4 w-4 shrink-0 text-[var(--derma-purple)]" />
                    {priorityLabel(ticket.priority)}
                  </dd>
                </div>
                <div className="px-2">
                  <dt className="text-xs text-gray-600">Replies</dt>
                  <dd className="mt-1 text-xs font-semibold leading-snug tabular-nums text-gray-900 sm:text-sm">
                    {ticket.responses.length || 'None yet'}
                  </dd>
                </div>
              </dl>
            </div>
          </section>

          <CustomerLetter
            title="Your message"
            message={ticket.message}
            name={customerName}
            createdAt={ticket.created_at}
          />

          <section className="rounded-2xl border border-[#E4D3EC] bg-white p-5 sm:p-7">
            <CountHeading count={ticket.responses.length}>Conversation</CountHeading>
            <ConversationThread
              viewer="customer"
              empty={
                isTicketClosed
                  ? { title: 'No replies here', detail: 'This ticket was wrapped up without a written reply.' }
                  : { title: 'No replies yet', detail: 'Our team typically responds within 24-48 hours.' }
              }
              messages={ticket.responses.map((response) => {
                const staffName = response.staff_name || 'DermaSpace Support'
                return {
                  id: response.id,
                  author: response.is_staff ? staffName : customerName,
                  note: response.is_staff ? 'Dermaspace team' : undefined,
                  fromTeam: response.is_staff,
                  createdAt: response.created_at,
                  message: response.message,
                  avatar: response.is_staff ? (
                    <SharedUserAvatar
                      // Uploaded portrait first, then the role's default.
                      avatarUrl={
                        resolveAdminAvatar(
                          response.staff_avatar_url,
                          response.staff_role,
                          response.staff_gender,
                        ) ?? STAFF_DEFAULT_AVATAR
                      }
                      role={response.staff_role || 'staff'}
                      gender={response.staff_gender}
                      sizePx={72}
                      fallback={initialsFor(staffName) || 'DS'}
                    />
                  ) : (
                    <SharedUserAvatar
                      avatarUrl={user?.avatarUrl}
                      firstName={user?.firstName}
                      lastName={user?.lastName}
                      sizePx={72}
                      fallback="U"
                    />
                  ),
                }
              })}
            />

            <div className="mt-6 border-t border-[#E4D3EC] pt-5">
              {success && (
                <div role="status" className="mb-4 flex items-center gap-2 rounded-xl bg-[#F7F1FA] p-3 text-sm text-[var(--derma-purple-dark)]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  {success}
                </div>
              )}

              {error && (
                <div role="alert" className="mb-4 flex items-center gap-2 rounded-xl border border-[#C79BDB] bg-[#F7F1FA] p-3 text-sm font-medium text-[var(--derma-purple)]">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  {error}
                </div>
              )}

              {isTicketClosed ? (
                <div className="space-y-4">
                  <TicketReviewPrompt ticketId={ticket.ticket_id} status={ticket.status} />
                  <div className="flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
                    <p className="flex items-center gap-2 text-sm text-gray-600">
                      <Lock className="h-4 w-4 shrink-0 text-[var(--derma-purple)]" />
                      Thread locked. Need more help?
                    </p>
                    <Link
                      href="/dashboard/support"
                      className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[var(--derma-purple)] px-5 text-sm font-semibold text-[var(--derma-purple)] transition-colors hover:bg-[#F7F1FA] sm:w-auto"
                    >
                      Open a new ticket
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSendReply}>
                  <label htmlFor="ticket-reply" className="mb-2 block text-sm font-semibold text-gray-900">
                    Add a reply
                  </label>
                  <textarea
                    id="ticket-reply"
                    value={reply}
                    onChange={(e) => setReply(e.target.value)}
                    placeholder="Type your reply here..."
                    rows={4}
                    className="mb-3 w-full resize-none rounded-xl border border-[#E4D3EC] px-4 py-3 text-sm outline-none transition-colors placeholder:text-gray-500 focus:border-[var(--derma-purple)] focus:ring-1 focus:ring-[var(--derma-purple)]/20"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <p className="hidden text-xs text-gray-600 sm:block">
                      Our team typically responds within 24-48 hours
                    </p>
                    <button
                      type="submit"
                      disabled={!reply.trim() || isSending}
                      className="ml-auto inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--derma-purple)] px-6 text-sm font-semibold text-white transition-colors hover:bg-[var(--derma-purple-dark)] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                    >
                      {isSending ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Sending
                        </>
                      ) : (
                        <>
                          <Send className="h-4 w-4" />
                          Send
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </section>
        </div>
      </main>
      <Footer />
    </>
  )
}
