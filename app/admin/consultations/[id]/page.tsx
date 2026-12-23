'use client'

/**
 * Admin consultation detail page.
 *
 * Shares its opening block, progress and request panel with the staff and
 * customer pages (components/consultation/consultation-detail). Status,
 * replies, internal notes and delete behave as they always have.
 */

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { Card, CardContent } from '@/components/ui/card'
import { AlertCircle, ArrowLeft, Check, Copy, Loader2, Lock, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ConsultationProgress, ConsultationRequest, ConsultationStage } from '@/components/consultation/consultation-detail'
import { DetailField, DetailPanel } from '@/components/shared/detail-page'
import { branchLabel, parseAppointment } from '@/lib/consultation-when'
import ReplyComposer from '@/components/admin/reply-composer'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { AttachmentList } from '@/components/shared/attachment-list'
import { UserAvatar } from '@/components/shared/user-avatar'
import type { ReplyAttachment } from '@/lib/attachments'
import { useAuth } from '@/hooks/use-auth'
import { useNotify } from '@/components/shared/notify'

interface Consultation {
  // UUID, not a numeric id. Keeping this as a string aligns with
  // consultations.id VARCHAR(36) in the schema.
  id: string
  name: string
  email: string
  phone: string
  location: string
  concerns: string[] | null
  message: string | null
  status: string
  assigned_to: string | null
  assigned_first_name: string | null
  assigned_last_name: string | null
  admin_notes: string | null
  scheduled_at: string | null
  created_at: string
  customer_avatar_url?: string | null
  customer_role?: string | null
  customer_gender?: string | null
  // Device / submission metadata (see migration 670). All nullable —
  // older rows predate this capture and stay undefined.
  is_anonymous?: boolean | null
  user_agent?: string | null
  browser?: string | null
  os?: string | null
  device_type?: string | null
  ip_address?: string | null
  geo_country?: string | null
  geo_city?: string | null
  geo_region?: string | null
}

interface Reply {
  id: string
  message: string
  is_internal: boolean
  is_staff?: boolean
  created_at: string
  staff_first_name: string | null
  staff_last_name: string | null
  customer_first_name?: string | null
  customer_last_name?: string | null
  // The customer-facing display name set on the reply (Admin / Franca /
  // Itunu / custom). Optional — falls back to the real staff name.
  sender_display_name?: string | null
  author_avatar_url?: string | null
  /** File attachments uploaded with the reply (images / PDFs). */
  attachments?: ReplyAttachment[] | null
  // marked true for optimistic rows so we can dim them while the POST
  // is in flight.
  _pending?: boolean
}

type StatusKey = 'pending' | 'confirmed' | 'completed' | 'cancelled'

const STATUSES: StatusKey[] = ['pending', 'confirmed', 'completed', 'cancelled']

export default function ConsultationDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const notify = useNotify()
  const id = params?.id
  const { user: currentUser } = useAuth()
  const defaultSenderName = currentUser
    ? `${currentUser.firstName || ''} ${currentUser.lastName || ''}`.trim() ||
      'Admin'
    : 'Admin'

  const [consultation, setConsultation] = useState<Consultation | null>(null)
  const [replies, setReplies] = useState<Reply[]>([])
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(false)
  const [sending, setSending] = useState(false)
  const [replyMessage, setReplyMessage] = useState('')
  const [replyAttachments, setReplyAttachments] = useState<ReplyAttachment[]>([])
  const [isInternal, setIsInternal] = useState(false)
  const [senderName, setSenderName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<'email' | 'phone' | null>(null)
  // Destructive-delete flow — gated behind the shared ConfirmDialog
  // action card so a stray tap can't wipe a request.
  const [showDelete, setShowDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const loadReplies = useCallback(async (consId: string) => {
    try {
      const res = await fetch(
        `/api/admin/reply?requestType=consultation&requestId=${encodeURIComponent(consId)}`,
        { cache: 'no-store' },
      )
      if (res.ok) {
        const data = await res.json()
        setReplies(data.replies || [])
      }
    } catch {
      /* non-fatal */
    }
  }, [])

  useEffect(() => {
    if (!id) return
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/admin/consultations/${id}`, {
          cache: 'no-store',
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to load')
        if (!cancelled) {
          setConsultation(data.consultation)
          await loadReplies(String(data.consultation.id))
        }
      } catch (e) {
        if (!cancelled)
          setError(e instanceof Error ? e.message : 'Failed to load')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id, loadReplies])

  const changeStatus = async (status: string) => {
    if (!consultation) return
    setUpdating(true)
    try {
      const res = await fetch('/api/admin/consultations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          consultationId: consultation.id,
          action: 'update_status',
          value: status,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (res.ok) {
        setConsultation({ ...consultation, status })
        const noticeMap: Record<string, string> = {
          confirmed: 'Consultation confirmed and confirmation email triggered.',
          completed: 'Consultation marked completed.',
          cancelled: 'Consultation marked cancelled.',
          pending: 'Consultation moved back to pending.',
        }
        notify.success('Status updated', noticeMap[status] || `Status changed to ${status}.`)
      } else {
        notify.error('Could not update status', body.error || 'Please try again.')
      }
    } catch {
      notify.error('Network error', 'Failed to update consultation status.')
    } finally {
      setUpdating(false)
    }
  }

  const handleDelete = async () => {
    if (!consultation || deleting) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/admin/consultations/${consultation.id}`, {
        method: 'DELETE',
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        notify.error('Could not delete', body.error || 'Please try again.')
        return
      }
      notify.success('Consultation deleted', 'The request has been removed.')
      router.push('/admin/consultations')
    } catch {
      notify.error('Network error', 'Please try again in a moment.')
    } finally {
      setDeleting(false)
      setShowDelete(false)
    }
  }

  const sendReply = async () => {
    if (!consultation || (!replyMessage.trim() && replyAttachments.length === 0) || sending) return

    const message = replyMessage
    const wasInternal = isInternal
    const sender = senderName.trim() || defaultSenderName
    const draftAttachments = replyAttachments

    // Optimistic insert — the admin sees their reply immediately
    // instead of staring at an empty input wondering if anything
    // happened.
    const tempId = `temp-${Date.now()}`
    const optimistic: Reply = {
      id: tempId,
      message,
      is_internal: wasInternal,
      created_at: new Date().toISOString(),
      staff_first_name: currentUser?.firstName || 'You',
      staff_last_name: currentUser?.lastName || '',
      sender_display_name: wasInternal ? null : sender,
      attachments: draftAttachments,
      _pending: true,
    }
    setReplies((prev) => [...prev, optimistic])
    setReplyMessage('')
    setReplyAttachments([])
    setSending(true)

    try {
      const res = await fetch('/api/admin/reply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestType: 'consultation',
          requestId: consultation.id,
          userEmail: consultation.email,
          message,
          isInternal: wasInternal,
          senderDisplayName: wasInternal ? undefined : sender,
          attachments: draftAttachments,
        }),
      })

      if (!res.ok) {
        setReplies((prev) => prev.filter((r) => r.id !== tempId))
        setReplyMessage(message)
        setReplyAttachments(draftAttachments)
      } else {
        try {
          const repliesRes = await fetch(
            `/api/admin/reply?requestType=consultation&requestId=${encodeURIComponent(
              String(consultation.id),
            )}`,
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
                Math.abs(new Date(r.created_at).getTime() - optimisticAt) <
                  5 * 60_000,
            )
            if (matched) {
              setReplies(serverReplies)
            } else {
              setReplies((prev) => {
                const tempRow =
                  prev.find((r) => r.id === tempId) ?? {
                    ...optimistic,
                    _pending: false,
                  }
                const merged = [...serverReplies, tempRow]
                return merged.sort(
                  (a, b) =>
                    new Date(a.created_at).getTime() -
                    new Date(b.created_at).getTime(),
                )
              })
            }
          }
        } catch {
          /* leave optimistic row visible */
        }
      }
    } catch {
      setReplies((prev) => prev.filter((r) => r.id !== tempId))
      setReplyMessage(message)
      setReplyAttachments(draftAttachments)
    } finally {
      setSending(false)
    }
  }

  // Derive a display name + initials defensively. The detail API now
  // composes `name` from `first_name || ' ' || last_name`, but if a
  // row legitimately lacks both we want the page to keep rendering.
  const displayName = useMemo(
    () =>
      consultation
        ? (
            consultation.name?.trim() ||
            consultation.email ||
            'Consultation'
          ).toString()
        : '',
    [consultation],
  )

  const initials = useMemo(() => {
    if (!displayName) return 'C'
    return (
      displayName
        .split(' ')
        .map((p) => p.charAt(0))
        .filter(Boolean)
        .slice(0, 2)
        .join('')
        .toUpperCase() || 'C'
    )
  }, [displayName])

  const copyToClipboard = (kind: 'email' | 'phone', value: string) => {
    if (!value) return
    try {
      navigator.clipboard.writeText(value)
      setCopied(kind)
      window.setTimeout(() => setCopied((c) => (c === kind ? null : c)), 1500)
    } catch {
      /* clipboard blocked — silent */
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-6 h-6 animate-spin text-[#7B2D8E]" />
      </div>
    )
  }

  if (error || !consultation) {
    return (
      <Card className="max-w-md mx-auto">
        <CardContent className="py-12 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#7B2D8E]/10 flex items-center justify-center mx-auto">
            <AlertCircle className="w-5 h-5 text-[#7B2D8E]" />
          </div>
          <div>
            <h2 className="font-semibold text-gray-900">
              Unable to load consultation
            </h2>
            <p className="text-sm text-gray-500 mt-1">
              {error || 'Not found'}
            </p>
          </div>
          <Link
            href="/admin/consultations"
            className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#7B2D8E] text-white text-sm font-medium hover:bg-[#5A1D6A] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to consultations
          </Link>
        </CardContent>
      </Card>
    )
  }

  const when = parseAppointment(consultation.scheduled_at)

  const currentStatus: StatusKey = (STATUSES as string[]).includes(
    consultation.status,
  )
    ? (consultation.status as StatusKey)
    : 'pending'
  const concerns = consultation.concerns ?? []
  const assigned = [consultation.assigned_first_name, consultation.assigned_last_name].filter(Boolean).join(' ')
  const deviceLine = formatDeviceLine(consultation)
  const geoLine = formatGeoLine(consultation)
  const hasDevice = consultation.is_anonymous != null || deviceLine || geoLine || consultation.ip_address || consultation.user_agent

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-10 text-gray-900 [--primary:var(--derma-purple)]">
      <div className="flex items-center justify-between gap-3">
        <Link href="/admin/consultations" className="inline-flex items-center gap-2 text-sm text-gray-500 transition-colors hover:text-primary">
          <ArrowLeft className="h-4 w-4" />
          Back to consultations
        </Link>
        {currentUser?.role === 'admin' && (
          <button
            type="button"
            onClick={() => setShowDelete(true)}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-gray-200 bg-white px-3 text-xs font-medium text-red-700 transition-colors hover:border-red-200 hover:bg-red-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </button>
        )}
      </div>

      <ConsultationStage
        role="admin"
        eyebrow={`Consultation #${String(consultation.id).slice(0, 8)}`}
        name={displayName}
        avatar={
          <UserAvatar
            avatarUrl={consultation.customer_avatar_url}
            role={consultation.customer_role}
            gender={consultation.customer_gender}
            sizePx={152}
            fallback={initials}
            imgClassName="h-full w-full object-cover"
          />
        }
        status={currentStatus}
        when={when}
        branch={branchLabel(consultation.location)}
      />

      <ConsultationProgress role="admin" status={currentStatus} createdAt={consultation.created_at} when={when}>
        <p className="mb-2.5 flex items-center gap-2 text-xs sm:text-sm text-gray-500">
          Move to
          {updating && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
        </p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Update status">
          {STATUSES.map((s) => {
            const active = consultation.status === s
            return (
              <Button
                key={s}
                size="sm"
                variant="outline"
                disabled={updating || active}
                aria-pressed={active}
                onClick={() => changeStatus(s)}
                className={`rounded-full text-xs capitalize shadow-none ${active ? 'border-[#F3E8F7] bg-[#F3E8F7] text-[#5A1D6A] disabled:opacity-100' : ''}`}
              >
                {s}
              </Button>
            )
          })}
        </div>
      </ConsultationProgress>

      <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <ConsultationRequest title="Customer notes" concerns={concerns} note={consultation.message} />

          <DetailPanel
            title="Conversation"
            action={replies.length > 0 && <span className="text-sm text-gray-500">{replies.length} {replies.length === 1 ? 'message' : 'messages'}</span>}
          >
            {replies.length === 0 ? (
              <p className="text-sm leading-relaxed text-gray-500">
                No replies yet<br />Send the first reply below — the customer will get an email and an in-app notification.
              </p>
            ) : (
              <ol className="space-y-4">
                {replies.map((r) => (
                  <ConversationBubble
                    key={r.id}
                    reply={r}
                    customerFallbackName={displayName}
                    customerAvatarUrl={consultation.customer_avatar_url}
                    customerRole={consultation.customer_role}
                    customerGender={consultation.customer_gender}
                  />
                ))}
              </ol>
            )}

            <div className="mt-4 border-t border-gray-100 pt-4">
              <ReplyComposer
                value={replyMessage}
                onChange={setReplyMessage}
                isInternal={isInternal}
                onIsInternalChange={setIsInternal}
                senderName={senderName || defaultSenderName}
                onSenderNameChange={setSenderName}
                defaultSenderName={defaultSenderName}
                sending={sending}
                onSend={sendReply}
                aiContext={`Replying to a consultation request about ${
                  concerns.length ? concerns.join(', ') : 'a skin concern'
                }.`}
                attachments={replyAttachments}
                onAttachmentsChange={setReplyAttachments}
                attachmentFolder="consultations"
              />
            </div>
          </DetailPanel>
        </div>

        <aside className="min-w-0 space-y-4 sm:space-y-5">
          <DetailPanel title="Contact">
            <div className="space-y-3">
              <ContactRow
                label="Email"
                value={consultation.email}
                href={`mailto:${consultation.email}`}
                onCopy={() => copyToClipboard('email', consultation.email)}
                copied={copied === 'email'}
              />
              <ContactRow
                label="Phone"
                value={consultation.phone}
                href={`tel:${consultation.phone}`}
                onCopy={() => copyToClipboard('phone', consultation.phone)}
                copied={copied === 'phone'}
              />
            </div>
          </DetailPanel>

          {(assigned || consultation.admin_notes) && (
            <DetailPanel title="Team">
              {assigned && <dl><DetailField label="Assigned to">{assigned}</DetailField></dl>}
              {consultation.admin_notes && (
                <div className="mt-3 first:mt-0">
                  <p className="text-sm text-gray-500">Internal note</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-gray-900 [overflow-wrap:anywhere]">{consultation.admin_notes}</p>
                </div>
              )}
            </DetailPanel>
          )}

          {hasDevice && (
            <DetailPanel title="Device & submission">
              <dl>
                {consultation.is_anonymous != null && (
                  <DetailField label="Sender">{consultation.is_anonymous ? 'Submitted by an anonymous visitor' : 'Submitted by a signed-in customer'}</DetailField>
                )}
                {deviceLine && <DetailField label="Device">{deviceLine}</DetailField>}
                {geoLine && <DetailField label="Location">{geoLine}</DetailField>}
                {consultation.ip_address && <DetailField label="IP address">{consultation.ip_address}</DetailField>}
              </dl>
              {consultation.user_agent && (
                <details className="mt-3 border-t border-gray-100 pt-3">
                  <summary className="cursor-pointer text-sm text-gray-500 hover:text-primary">User agent</summary>
                  <p className="mt-2 break-all text-xs leading-relaxed text-gray-600">{consultation.user_agent}</p>
                </details>
              )}
            </DetailPanel>
          )}
        </aside>
      </div>

      <ConfirmDialog
        open={showDelete}
        variant="danger"
        title="Delete this consultation?"
        description={
          <>
            This permanently removes{' '}
            <span className="font-medium text-gray-700">{displayName}</span>
            &apos;s consultation request and its conversation history. This
            cannot be undone.
          </>
        }
        confirmLabel="Delete request"
        cancelLabel="Keep it"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setShowDelete(false)}
      />
    </div>
  )
}

// ───────────────────────────── Subcomponents ──────────────────────────────

// Compose "Chrome on Android (mobile)" from the stored parts.
function formatDeviceLine(c: Consultation): string | null {
  const parts: string[] = []
  if (c.browser) parts.push(c.browser)
  if (c.os) parts.push(`on ${c.os}`)
  let line = parts.join(' ')
  if (c.device_type) line += `${line ? ' ' : ''}(${c.device_type})`
  return line || null
}

// Compose "Lagos, Lagos State, Nigeria" from the stored geo parts.
function formatGeoLine(c: Consultation): string | null {
  const parts = [c.geo_city, c.geo_region, c.geo_country].filter(Boolean) as string[]
  const unique = [...new Set(parts)]
  return unique.length > 0 ? unique.join(', ') : null
}

function ContactRow({
  label,
  value,
  href,
  onCopy,
  copied,
}: {
  label: string
  value: string
  href: string
  onCopy: () => void
  copied: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs text-gray-500">{label}</p>
        {value ? (
          <a href={href} className="text-sm font-medium text-gray-900 hover:text-primary hover:underline [overflow-wrap:anywhere]">{value}</a>
        ) : (
          <p className="text-sm font-medium text-gray-900">—</p>
        )}
      </div>
      {value && (
        <button
          type="button"
          onClick={onCopy}
          aria-label={copied ? `${label} copied` : `Copy ${label.toLowerCase()}`}
          className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#F3E8F7] text-[#5A1D6A] transition-colors hover:bg-[#E9D5FF]"
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        </button>
      )}
    </div>
  )
}

function ConversationBubble({
  reply,
  customerFallbackName,
  customerAvatarUrl,
  customerRole,
  customerGender,
}: {
  reply: Reply
  customerFallbackName?: string
  customerAvatarUrl?: string | null
  customerRole?: string | null
  customerGender?: string | null
}) {
  const realName =
    [reply.staff_first_name, reply.staff_last_name].filter(Boolean).join(' ') ||
    'Staff'
  const displayed =
    !reply.is_internal && reply.sender_display_name
      ? reply.sender_display_name
      : null
  const aliased =
    !!displayed && displayed.toLowerCase() !== realName.toLowerCase()
  const time = new Date(reply.created_at).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })

  // Internal notes float left with a dashed edge; customer follow-up messages float
  // left in neutral gray; outgoing staff replies sit on the right in
  // brand purple.
  if (reply.is_internal) {
    return (
      <li className={`max-w-[88%] ${reply._pending ? 'opacity-60' : ''}`}>
        <div className="flex items-center gap-1.5 mb-1.5 text-xs text-gray-500">
          <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#F3E8F7] text-[9px] font-semibold text-[#5A1D6A]">
            <UserAvatar
              avatarUrl={reply.author_avatar_url}
              firstName={reply.staff_first_name}
              lastName={reply.staff_last_name}
              role="staff"
              sizePx={56}
              fallback="DS"
              imgClassName="h-full w-full object-cover"
            />
          </span>
          <Lock className="w-3 h-3 text-[#7B2D8E]" />
          <span className="font-medium text-gray-700">{realName}</span>
          <span className="font-semibold text-[10px] text-[#5A1D6A] bg-[#F3E8F7] rounded-full px-1.5 py-0.5">
            Internal
          </span>
          <span className="ml-auto">
            {reply._pending ? 'Sending…' : time}
          </span>
        </div>
        <div className="rounded-2xl rounded-tl-md border border-dashed border-[#7B2D8E]/40 bg-white px-4 py-3">
          <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap">
            {reply.message}
          </p>
          <AttachmentList attachments={reply.attachments} tone="light" />
        </div>
      </li>
    )
  }

  if (reply.is_staff === false) {
    const customerName =
      [reply.customer_first_name, reply.customer_last_name]
        .filter(Boolean)
        .join(' ')
        .trim() ||
      reply.sender_display_name ||
      customerFallbackName ||
      'Customer'

    return (
      <li className={`max-w-[88%] ${reply._pending ? 'opacity-60' : ''}`}>
        <div className="flex items-center gap-1.5 mb-1.5 text-xs text-gray-500">
          <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#7B2D8E]/10 text-[9px] font-semibold text-[#7B2D8E] ring-1 ring-[#7B2D8E]/15">
            <UserAvatar
              avatarUrl={reply.author_avatar_url || customerAvatarUrl}
              firstName={reply.customer_first_name || customerName}
              lastName={reply.customer_last_name}
              role={customerRole}
              gender={customerGender}
              sizePx={56}
              fallback={customerName.slice(0, 2).toUpperCase()}
              imgClassName="h-full w-full object-cover"
            />
          </span>
          <span className="font-medium text-gray-700">{customerName}</span>
          <span className="font-semibold text-[10px] text-gray-600 bg-gray-100 rounded-full px-1.5 py-0.5">
            Customer
          </span>
          <span className="ml-auto">
            {reply._pending ? 'Sending…' : time}
          </span>
        </div>
        <div className="rounded-2xl rounded-tl-md bg-gray-100 px-4 py-3">
          <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap">
            {reply.message}
          </p>
          <AttachmentList attachments={reply.attachments} tone="light" />
        </div>
      </li>
    )
  }

  return (
    <li className={`ml-auto w-fit max-w-[88%] ${reply._pending ? 'opacity-60' : ''}`}>
      <div className="flex items-center justify-end gap-1.5 mb-1.5 text-xs text-gray-500">
        <span className="font-medium text-gray-700">{realName}</span>
        {aliased && (
          <span className="text-[#7B2D8E] font-medium">
            · sent as {displayed}
          </span>
        )}
        <span className="text-gray-300">·</span>
        <span>{reply._pending ? 'Sending…' : time}</span>
        <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#7B2D8E]/10 text-[9px] font-semibold text-[#7B2D8E] ring-1 ring-[#7B2D8E]/15">
          <UserAvatar
            avatarUrl={reply.author_avatar_url}
            firstName={reply.staff_first_name}
            lastName={reply.staff_last_name}
            role="staff"
            sizePx={56}
            fallback="DS"
            imgClassName="h-full w-full object-cover"
          />
        </span>
      </div>
      <div className="rounded-2xl rounded-tr-md bg-[#7B2D8E] text-white px-4 py-3">
        <p className="text-sm leading-relaxed whitespace-pre-wrap">
          {reply.message}
        </p>
        <AttachmentList attachments={reply.attachments} tone="dark" />
      </div>
    </li>
  )
}
