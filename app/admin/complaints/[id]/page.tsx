'use client'

/**
 * Admin complaint / ticket detail
 *
 * Replaces the previous centered modal. Admins now land on a full page
 * when they tap a row in the inbox, which makes every interaction
 * (status, priority, internal notes, replies) feel like a normal page
 * action — no overlay, no z-index games, deep-linkable, and the
 * browser back button behaves the way you'd expect.
 */

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { AlertCircle, ArrowLeft, Check, Copy, CornerDownRight, Loader2, Trash2 } from 'lucide-react'
import ReplyComposer from '@/components/admin/reply-composer'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { useAuth } from '@/hooks/use-auth'
import { useNotify } from '@/components/shared/notify'
import { UserAvatar } from '@/components/shared/user-avatar'
import {
  CaseTicket,
  ConversationThread,
  CountHeading,
  CustomerDetails,
  CustomerLetter,
  formatDay,
  formatTime,
  ticketButton,
} from '@/components/support/ticket-case'

const initialsFor = (name: string) =>
  (name.match(/\b\w/g) || []).join('').slice(0, 2).toUpperCase() || 'U'

interface Complaint {
  id: number
  name: string
  email: string
  phone: string | null
  subject: string | null
  message: string
  status: string
  priority: string
  category: string | null
  assigned_to: string | null
  assigned_first_name: string | null
  assigned_last_name: string | null
  created_at: string
  resolved_at: string | null
  source: 'complaint' | 'ticket'
  ticket_id: string | null
  customer_avatar_url?: string | null
  customer_role?: string | null
  customer_gender?: string | null
}

interface Reply {
  id: string
  message: string
  is_internal: boolean
  /**
   * TRUE for replies authored by an admin / staff member, FALSE for
   * the customer's own messages on a ticket. The conversation
   * timeline keys off this so customer replies render as customer
   * bubbles and don't get mistakenly attributed to "Support".
   */
  is_staff?: boolean
  created_at: string
  staff_first_name: string | null
  staff_last_name: string | null
  /** Customer's name for replies the customer authored. NULL on staff replies. */
  customer_first_name?: string | null
  customer_last_name?: string | null
  // When set, the customer-facing display name used on the email and
  // in the in-app conversation (e.g. "Franca", "Itunu"). Falls back
  // to the staff member's real name when null.
  sender_display_name?: string | null
  /** Responder's resolved portrait URL (uploaded or role default). NULL on customer replies. */
  author_avatar_url?: string | null
}

export default function ComplaintDetailPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const router = useRouter()
  const id = params.id as string
  const source = (searchParams.get('source') || 'complaint') as 'ticket' | 'complaint'

  const { user: currentUser } = useAuth()
  const notify = useNotify()
  const defaultSenderName = currentUser
    ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() || 'Admin'
    : 'Admin'

  const [complaint, setComplaint] = useState<Complaint | null>(null)
  const [replies, setReplies] = useState<Reply[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updating, setUpdating] = useState(false)
  const [replyMessage, setReplyMessage] = useState('')
  const [isInternal, setIsInternal] = useState(false)
  const [senderName, setSenderName] = useState('')
  const [sending, setSending] = useState(false)
  // Destructive delete — gated behind the shared ConfirmDialog action
  // card instead of a raw window.confirm().
  const [showDelete, setShowDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  // Tap-to-copy affordance on contact rows and the original request body.
  const [copied, setCopied] = useState<'email' | 'phone' | 'message' | null>(null)

  const copyToClipboard = (kind: 'email' | 'phone' | 'message', value: string) => {
    if (!value) return
    try {
      navigator.clipboard.writeText(value)
      setCopied(kind)
      window.setTimeout(() => setCopied((c) => (c === kind ? null : c)), 1500)
    } catch {
      /* clipboard blocked — silent */
    }
  }

  const scrollToComposer = () => {
    const el = document.getElementById('reply-composer-section')
    if (!el) return
    el.scrollIntoView({ behavior: 'smooth', block: 'center' })
    const textarea = el.querySelector('textarea')
    if (textarea instanceof HTMLTextAreaElement) {
      window.setTimeout(() => textarea.focus(), 200)
    }
  }

  const handleDelete = async () => {
    if (!complaint || deleting) return
    setDeleting(true)
    try {
      const res = await fetch(
        `/api/admin/complaints/${complaint.id}?source=${complaint.source}`,
        { method: 'DELETE' },
      )
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        notify.error('Could not delete', body.error || 'Try again.')
        return
      }
      notify.success('Deleted', 'The record has been removed.')
      router.push('/admin/complaints')
    } catch {
      notify.error('Network error', 'Please try again.')
    } finally {
      setDeleting(false)
      setShowDelete(false)
    }
  }

  const fetchAll = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      // cache: 'no-store' is critical here — otherwise the browser /
      // Next data cache can serve a stale snapshot from before the
      // admin's last reply, making the conversation appear empty
      // after a hard refresh. The admin reported "I send a reply, it
      // shows, but after I refresh it's gone" — that's a stale GET.
      const res = await fetch(`/api/admin/complaints/${id}?source=${source}`, {
        cache: 'no-store',
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body?.error || 'Failed to load')
      }
      const body = await res.json()
      setComplaint(body.complaint)

      const repliesRes = await fetch(
        `/api/admin/reply?requestType=${source}&requestId=${id}`,
        { cache: 'no-store' },
      )
      if (repliesRes.ok) {
        const repliesBody = await repliesRes.json()
        setReplies(repliesBody.replies || [])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [id, source])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  const handleUpdate = async (action: 'update_status' | 'update_priority', value: string) => {
    if (!complaint) return
    // Field name shared between optimistic update + toast text.
    const field = action === 'update_status' ? 'status' : 'priority'
    // Snapshot the previous value so we can roll back on failure
    // without re-fetching the whole record.
    const previous = complaint[field]
    setUpdating(true)
    // Optimistic update — pop the new pill state immediately so the
    // admin sees the click register without a round-trip flash.
    setComplaint({ ...complaint, [field]: value })
    try {
      const res = await fetch('/api/admin/complaints', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          complaintId: complaint.id,
          action,
          value,
          source: complaint.source,
        }),
      })
      if (!res.ok) {
        throw new Error('failed')
      }
      // Friendly confirmation banner so the operator gets a clear
      // "yes that worked" cue. Status changes in particular are
      // high-stakes (they drive auto-emails to the customer when the
      // status hits resolved/closed) and the previous UX gave no
      // feedback at all — admins were tapping the pill repeatedly to
      // make sure it had registered.
      const human = value.replace(/_/g, ' ')
      if (field === 'status') {
        notify.success(
          `Status set to ${human}`,
          complaint.email && previous !== value
            ? 'The customer will be notified by email.'
            : 'The ticket has been updated.',
        )
      } else {
        notify.success(`Priority set to ${human}`, 'Saved.')
      }
    } catch {
      // Roll back the optimistic change and surface the failure.
      setComplaint({ ...complaint, [field]: previous })
      notify.error(
        `Could not update ${field}`,
        'Please try again in a moment.',
      )
    } finally {
      setUpdating(false)
    }
  }

  const handleSendReply = async () => {
    if (!complaint || !replyMessage.trim()) return

    // Optimistic insertion so the reply lands in the conversation the
    // instant the admin hits Send — no staring at an empty textarea
    // waiting for the POST round-trip + refetch. We assign a temporary
    // string id, drop the row into `replies`, then reconcile against the
    // server once the POST returns. On failure we roll the row back and
    // restore the draft text and internal-note toggle.
    const draft = replyMessage.trim()
    const wasInternal = isInternal
    const sender = senderName.trim() || defaultSenderName
    const tempId = `temp-${Date.now()}`
    const optimistic: Reply = {
      id: tempId,
      message: draft,
      is_internal: wasInternal,
      is_staff: true,
      created_at: new Date().toISOString(),
      // Seed the optimistic row with the admin's real name so the
      // admin-side conversation shows who actually replied. The alias
      // is stored separately so the "sent as ..." tag renders.
      staff_first_name: currentUser?.firstName || 'You',
      staff_last_name: currentUser?.lastName || '',
      customer_first_name: null,
      customer_last_name: null,
      sender_display_name: wasInternal ? null : sender,
    }

    setSending(true)
    setReplyMessage('')
    setReplies((prev) => [...prev, optimistic])

    try {
      const res = await fetch('/api/admin/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType: complaint.source,
          requestId: complaint.id,
          ticketCode: complaint.ticket_id || undefined,
          userEmail: complaint.email,
          message: draft,
          isInternal: wasInternal,
          senderDisplayName: wasInternal ? undefined : sender,
        }),
      })
      if (!res.ok) throw new Error('Failed to send reply')

      // Refetch the authoritative list. Previously we did
      // `setReplies(body.replies || [])` which blew away the
      // optimistic row whenever the server hadn't yet caught up
      // (replication lag, wrong source param, ticket vs complaint
      // table mismatch on misnavigated URLs) — that's exactly the
      // "I sent a reply and it disappears from my chat" bug the
      // user reported. We now MERGE: keep the optimistic row in
      // state until a server row with the same content (within the
      // last 5 minutes) shows up, then drop it. This means the
      // admin's reply never visually vanishes after Send, even on a
      // stale read.
      const repliesRes = await fetch(
        `/api/admin/reply?requestType=${complaint.source}&requestId=${complaint.id}`,
        { cache: 'no-store' },
      )
      if (repliesRes.ok) {
        const body = await repliesRes.json()
        const serverReplies: Reply[] = body.replies || []
        const optimisticAt = new Date(optimistic.created_at).getTime()
        const matched = serverReplies.some(
          (r) =>
            r.message === optimistic.message &&
            r.is_internal === optimistic.is_internal &&
            Math.abs(new Date(r.created_at).getTime() - optimisticAt) < 5 * 60_000,
        )
        if (matched) {
          setReplies(serverReplies)
        } else {
          // Server hasn't returned the new row yet — keep the
          // optimistic row visible and append any other server
          // rows we don't already have.
          setReplies((prev) => {
            const tempRow = prev.find((r) => r.id === tempId) ?? optimistic
            const serverIds = new Set(serverReplies.map((r) => String(r.id)))
            const merged = [
              ...serverReplies,
              // Only re-append the optimistic row if no server row matches.
              ...(serverIds.has(tempId) ? [] : [tempRow]),
            ]
            return merged.sort(
              (a, b) =>
                new Date(a.created_at).getTime() -
                new Date(b.created_at).getTime(),
            )
          })
        }
      }
    } catch {
      // Roll back the optimistic row and give the admin their draft back.
      setReplies((prev) => prev.filter((r) => r.id !== tempId))
      setReplyMessage(draft)
      setIsInternal(wasInternal)
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="w-6 h-6 text-[#7B2D8E] animate-spin" />
      </div>
    )
  }

  if (error || !complaint) {
    return (
      <div className="max-w-md mx-auto mt-16 rounded-2xl border border-gray-200 bg-white p-8 text-center">
        <div className="w-12 h-12 rounded-full bg-[#7B2D8E]/10 flex items-center justify-center mx-auto mb-3">
          <AlertCircle className="w-5 h-5 text-[#7B2D8E]" />
        </div>
        <h2 className="text-base font-semibold text-gray-900 mb-1">Unable to load</h2>
        <p className="text-sm text-gray-500 mb-4">{error || 'Unknown error'}</p>
        <button
          onClick={() => router.push('/admin/complaints')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7B2D8E] text-white text-sm font-medium hover:bg-[#7B2D8E]/90"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to inbox
        </button>
      </div>
    )
  }

  const isTicket = complaint.source === 'ticket'
  const reference = isTicket
    ? complaint.ticket_id || `Ticket #${complaint.id}`
    : `Complaint #${complaint.id}`

  return (
    <div className="space-y-4 pb-12">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <Link
          href="/admin/complaints"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm text-gray-600 transition-colors hover:text-[var(--derma-purple)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to support
        </Link>
        {currentUser?.role === 'admin' && (
          <button
            type="button"
            onClick={() => setShowDelete(true)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[var(--derma-purple)] transition-colors hover:bg-[#F1E6F5]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        )}
      </div>

      <CaseTicket
        kind={isTicket ? 'Support ticket' : 'Complaint'}
        code={complaint.ticket_id || `#${complaint.id}`}
        subject={complaint.subject || (isTicket ? 'Support enquiry' : 'Customer message')}
        name={complaint.name}
        category={complaint.category}
        createdAt={complaint.created_at}
        status={complaint.status}
        priority={complaint.priority}
        updating={updating}
        onStatusChange={(v) => handleUpdate('update_status', v)}
        onPriorityChange={(v) => handleUpdate('update_priority', v)}
        pageClassName="bg-gray-50"
        avatar={
          <UserAvatar
            avatarUrl={complaint.customer_avatar_url}
            role={complaint.customer_role}
            gender={complaint.customer_gender}
            sizePx={176}
            fallback={initialsFor(complaint.name || '')}
            imgClassName="h-full w-full object-cover"
          />
        }
        actions={
          <button type="button" onClick={scrollToComposer} className={ticketButton.solid}>
            <CornerDownRight className="h-4 w-4" />
            Reply
          </button>
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_336px]">
        <div className="min-w-0 space-y-4">
          <CustomerLetter
            title="Original request"
            message={complaint.message}
            name={complaint.name}
            createdAt={complaint.created_at}
            action={
              <button
                type="button"
                onClick={() => copyToClipboard('message', complaint.message)}
                aria-label="Copy request message"
                className="-mr-2 inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-[var(--derma-purple-dark)] focus-visible:outline-2 focus-visible:outline-[var(--derma-purple)]"
              >
                {copied === 'message' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied === 'message' ? 'Copied' : 'Copy'}
              </button>
            }
          />

          {/* The composer lives in the same card, so a reply lands in the
              stream that was just being read. */}
          <section className="rounded-2xl border border-[#E4D3EC] bg-white p-5 sm:p-7">
            <CountHeading count={replies.length}>Conversation</CountHeading>
            <ConversationThread
              viewer="team"
              empty={{
                title: 'No replies yet',
                detail: 'Send the first reply below. The customer gets it by email and in the app.',
              }}
              messages={replies.map((reply) => {
                // `is_staff` is the truth; the name check only covers old
                // rows saved before the flag existed.
                const fromTeam =
                  reply.is_staff !== false &&
                  (reply.is_staff === true ||
                    !!(reply.staff_first_name || reply.staff_last_name))
                const staffName =
                  [reply.staff_first_name, reply.staff_last_name].filter(Boolean).join(' ') || 'Support'
                const customerName =
                  [reply.customer_first_name, reply.customer_last_name].filter(Boolean).join(' ') ||
                  complaint.name ||
                  'Customer'
                const author = fromTeam ? staffName : customerName
                const alias = fromTeam && !reply.is_internal ? reply.sender_display_name : null
                return {
                  id: reply.id,
                  author,
                  fromTeam,
                  internal: reply.is_internal,
                  note:
                    alias && alias.toLowerCase() !== staffName.toLowerCase()
                      ? `sent as ${alias}`
                      : undefined,
                  createdAt: reply.created_at,
                  message: reply.message,
                  avatar: (
                    <UserAvatar
                      avatarUrl={
                        fromTeam
                          ? reply.author_avatar_url
                          : reply.author_avatar_url || complaint.customer_avatar_url
                      }
                      role={fromTeam ? 'staff' : complaint.customer_role}
                      gender={fromTeam ? undefined : complaint.customer_gender}
                      sizePx={72}
                      fallback={initialsFor(author)}
                      imgClassName="h-full w-full object-cover"
                    />
                  ),
                }
              })}
            />
            <section id="reply-composer-section" className="mt-6 border-t border-[#E4D3EC] pt-5">
              <ReplyComposer
                value={replyMessage}
                onChange={setReplyMessage}
                isInternal={isInternal}
                onIsInternalChange={setIsInternal}
                senderName={senderName || defaultSenderName}
                onSenderNameChange={setSenderName}
                defaultSenderName={defaultSenderName}
                sending={sending}
                onSend={handleSendReply}
                aiContext={`Replying to ${complaint.subject || 'a customer enquiry'}.`}
              />
            </section>
          </section>
        </div>

        <aside className="xl:sticky xl:top-4">
          <CustomerDetails
            email={complaint.email}
            phone={complaint.phone}
            copied={copied}
            onCopy={copyToClipboard}
            facts={[
              { label: 'Reference', value: reference },
              { label: 'Received', value: `${formatDay(complaint.created_at)}, ${formatTime(complaint.created_at)}` },
              { label: 'Category', value: complaint.category },
              {
                label: 'Assigned to',
                value: [complaint.assigned_first_name, complaint.assigned_last_name].filter(Boolean).join(' '),
              },
              { label: 'Resolved', value: complaint.resolved_at && formatDay(complaint.resolved_at) },
            ]}
          />
        </aside>
      </div>

      <ConfirmDialog
        open={showDelete}
        variant="danger"
        title={
          complaint.source === 'ticket'
            ? 'Delete this support ticket?'
            : 'Delete this complaint?'
        }
        description={
          <>
            This permanently removes{' '}
            <span className="font-medium text-gray-700">
              {complaint.ticket_id || `#${complaint.id}`}
            </span>{' '}
            and the full conversation with{' '}
            <span className="font-medium text-gray-700">{complaint.name}</span>.
            This cannot be undone.
          </>
        }
        confirmLabel="Delete record"
        cancelLabel="Keep it"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setShowDelete(false)}
      />
    </div>
  )
}
