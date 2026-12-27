"use client"

/**
 * Staff › Support inbox › Ticket / Complaint detail
 *
 * The staff-side equivalent of /admin/complaints/[id]. Same data
 * sources, same conversation thread, same status / priority controls
 * — but it lives under the staff console layout (purple sidebar +
 * StaffTopBar) so the breadcrumbs, navigation and sign-out flow stay
 * inside the operator's surface instead of bouncing into the admin
 * console (which redirects staff back to /dashboard on every visit).
 *
 * Why duplicate the admin page instead of routing staff to /admin/...?
 *   • app/admin/layout.tsx hard-redirects `role === 'staff'` users to
 *     /dashboard — so reusing the admin detail route would be a dead
 *     link for receptionists.
 *   • The two surfaces are intentionally close (same APIs, same
 *     ReplyComposer) so an admin and a staff member auditing the
 *     same ticket see the same content and audit log.
 *
 * The only operational difference: the customer-facing "send as"
 * sender alias picker (Admin / Franca / Itunu) is HIDDEN here. Staff
 * members reply as themselves; only admins can sign as the salon
 * contact aliases.
 */

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  CornerDownRight,
  Loader2,
  UserCheck,
} from "lucide-react"
import ReplyComposer from "@/components/admin/reply-composer"
import { useAuth } from "@/hooks/use-auth"
import { useNotify } from "@/components/shared/notify"
import { UserAvatar } from "@/components/shared/user-avatar"
import {
  CaseTicket,
  ConversationThread,
  CountHeading,
  CustomerDetails,
  CustomerLetter,
  formatDay,
  formatTime,
  ticketButton,
} from "@/components/support/ticket-case"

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
  source: "complaint" | "ticket"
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
   * TRUE for replies authored by an admin / staff member, FALSE for the
   * customer's own messages on a ticket. This is what the conversation
   * timeline keys off to decide whether a bubble renders on the right
   * (staff) or left (customer). Without this flag every customer reply
   * was getting drawn as a staff reply because the API also returned a
   * customer name in `staff_first_name` — so the thread looked like a
   * one-sided staff monologue.
   */
  is_staff?: boolean
  created_at: string
  staff_first_name: string | null
  staff_last_name: string | null
  /** Customer's name for replies the customer authored. NULL on staff replies. */
  customer_first_name?: string | null
  customer_last_name?: string | null
  /**
   * Customer-facing sender alias on the reply (e.g. "Franca"). Always
   * null on staff-authored replies — staff reply as themselves.
   */
  sender_display_name?: string | null
  /** Responder's resolved portrait URL (uploaded or role default). NULL on customer replies. */
  author_avatar_url?: string | null
}

const initialsFor = (name: string) => {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "?"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export default function StaffComplaintDetailPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const router = useRouter()
  const id = params.id as string
  const source = (searchParams.get("source") || "complaint") as
    | "ticket"
    | "complaint"

  const { user: currentUser } = useAuth()
  const notify = useNotify()
  const defaultSenderName = currentUser
    ? `${currentUser.firstName || ""} ${currentUser.lastName || ""}`.trim() ||
      "Staff"
    : "Staff"

  const [complaint, setComplaint] = useState<Complaint | null>(null)
  const [replies, setReplies] = useState<Reply[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [updating, setUpdating] = useState(false)
  const [replyMessage, setReplyMessage] = useState("")
  const [isInternal, setIsInternal] = useState(false)
  const [sending, setSending] = useState(false)
  const [assigning, setAssigning] = useState(false)

  const fetchAll = useCallback(async () => {
    setLoading(true)
    setError("")
    try {
      // cache: 'no-store' is critical — Next data cache will otherwise
      // serve a snapshot taken before the staff member's last reply
      // and the thread will look empty after a refresh.
      const res = await fetch(`/api/admin/complaints/${id}?source=${source}`, {
        cache: "no-store",
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body?.error || "Failed to load")
      }
      const body = await res.json()
      setComplaint(body.complaint)

      const repliesRes = await fetch(
        `/api/admin/reply?requestType=${source}&requestId=${id}`,
        { cache: "no-store" },
      )
      if (repliesRes.ok) {
        const repliesBody = await repliesRes.json()
        setReplies(repliesBody.replies || [])
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load")
    } finally {
      setLoading(false)
    }
  }, [id, source])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  const handleUpdate = async (
    action: "update_status" | "update_priority",
    value: string,
  ) => {
    if (!complaint) return
    const field = action === "update_status" ? "status" : "priority"
    const previous = complaint[field]
    setUpdating(true)
    // Optimistic update — pop the new pill immediately so the
    // operator's click registers without a round-trip flash.
    setComplaint({ ...complaint, [field]: value })
    try {
      const res = await fetch("/api/admin/complaints", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          complaintId: complaint.id,
          action,
          value,
          source: complaint.source,
        }),
      })
      if (!res.ok) throw new Error("failed")
      const human = value.replace(/_/g, " ")
      if (field === "status") {
        notify.success(
          `Status set to ${human}`,
          complaint.email && previous !== value
            ? "The customer will be notified by email."
            : "The ticket has been updated.",
        )
      } else {
        notify.success(`Priority set to ${human}`, "Saved.")
      }
    } catch {
      // Roll back the optimistic change and surface the failure.
      setComplaint({ ...complaint, [field]: previous })
      notify.error(
        `Could not update ${field}`,
        "Please try again in a moment.",
      )
    } finally {
      setUpdating(false)
    }
  }

  // Quick "Assign to me" action — only meaningful for complaint rows
  // (the admin API ignores assignment on tickets because support_tickets
  // has no assigned_to column yet). We hide the button on ticket rows
  // rather than render a dead one.
  const handleAssignToMe = async () => {
    if (!complaint || !currentUser || complaint.source !== "complaint") return
    setAssigning(true)
    const previousAssigned = complaint.assigned_to
    setComplaint({
      ...complaint,
      assigned_to: currentUser.id,
      assigned_first_name: currentUser.firstName || "",
      assigned_last_name: currentUser.lastName || "",
    })
    try {
      const res = await fetch("/api/admin/complaints", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          complaintId: complaint.id,
          action: "assign",
          value: currentUser.id,
          source: complaint.source,
        }),
      })
      if (!res.ok) throw new Error("failed")
      notify.success("Assigned to you", "You are now the owner of this ticket.")
    } catch {
      setComplaint((prev) =>
        prev ? { ...prev, assigned_to: previousAssigned } : prev,
      )
      notify.error("Could not assign", "Please try again.")
    } finally {
      setAssigning(false)
    }
  }

  const handleSendReply = async () => {
    if (!complaint || !replyMessage.trim()) return

    // Optimistic insertion — drop the reply into the thread the instant
    // the staff member hits Send. We assign a temporary string id,
    // append, then reconcile against the server once the POST returns.
    // On failure we roll the row back and restore the draft.
    const draft = replyMessage.trim()
    const wasInternal = isInternal
    const tempId = `temp-${Date.now()}`
    const optimistic: Reply = {
      id: tempId,
      message: draft,
      is_internal: wasInternal,
      is_staff: true,
      created_at: new Date().toISOString(),
      staff_first_name: currentUser?.firstName || "You",
      staff_last_name: currentUser?.lastName || "",
      customer_first_name: null,
      customer_last_name: null,
      sender_display_name: null,
    }

    setSending(true)
    setReplyMessage("")
    setReplies((prev) => [...prev, optimistic])

    try {
      const res = await fetch("/api/admin/reply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestType: complaint.source,
          requestId: complaint.id,
          ticketCode: complaint.ticket_id || undefined,
          userEmail: complaint.email,
          message: draft,
          isInternal: wasInternal,
          // Staff always sign as themselves — the alias picker is
          // hidden on the staff console (allowSenderPicker={false}).
        }),
      })
      if (!res.ok) throw new Error("Failed to send reply")

      // Refetch the authoritative thread. Merge with the optimistic
      // row so the staff member's reply never visually vanishes after
      // Send, even on a stale read (replication lag, etc).
      const repliesRes = await fetch(
        `/api/admin/reply?requestType=${complaint.source}&requestId=${complaint.id}`,
        { cache: "no-store" },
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
            const tempRow = prev.find((r) => r.id === tempId) ?? optimistic
            const serverIds = new Set(serverReplies.map((r) => String(r.id)))
            const merged = [
              ...serverReplies,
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
      setReplies((prev) => prev.filter((r) => r.id !== tempId))
      setReplyMessage(draft)
      setIsInternal(wasInternal)
      notify.error("Reply not sent", "Please try again in a moment.")
    } finally {
      setSending(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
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
        <h2 className="text-base font-semibold text-gray-900 mb-1">
          Unable to load
        </h2>
        <p className="text-sm text-gray-500 mb-4">{error || "Unknown error"}</p>
        <button
          onClick={() => router.push("/staff/complaints")}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7B2D8E] text-white text-sm font-medium hover:bg-[#7B2D8E]/90 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to inbox
        </button>
      </div>
    )
  }

  const assignedToMe =
    currentUser?.id && complaint.assigned_to === currentUser.id
  const canAssign = complaint.source === "complaint"

  const isTicket = complaint.source === "ticket"
  const reference = isTicket
    ? complaint.ticket_id || `Ticket #${complaint.id}`
    : `Complaint #${complaint.id}`
  const assignee =
    [complaint.assigned_first_name, complaint.assigned_last_name]
      .filter(Boolean)
      .join(" ") || "a teammate"

  const scrollToComposer = () => {
    const el = document.getElementById("reply-composer-section")
    el?.scrollIntoView({ behavior: "smooth", block: "center" })
    window.setTimeout(() => el?.querySelector("textarea")?.focus(), 200)
  }

  return (
    <div className="space-y-4 pb-12">
      {/* Breadcrumb stays inside /staff: the admin layout would redirect
          a staff member out. */}
      <div className="flex min-h-11 items-center gap-2 text-sm">
        <Link
          href="/staff/complaints"
          className="inline-flex min-h-11 shrink-0 items-center gap-1.5 text-gray-600 transition-colors hover:text-[var(--derma-purple)]"
        >
          <ArrowLeft className="h-4 w-4" />
          Support inbox
        </Link>
        <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#C79BDB]" />
        <span className="truncate font-medium text-gray-900">{reference}</span>
      </div>

      <CaseTicket
        kind={isTicket ? "Support ticket" : "Complaint"}
        code={complaint.ticket_id || `#${complaint.id}`}
        subject={complaint.subject || (isTicket ? "Support enquiry" : "Customer message")}
        name={complaint.name || "Anonymous"}
        category={complaint.category}
        createdAt={complaint.created_at}
        status={complaint.status}
        priority={complaint.priority}
        updating={updating}
        onStatusChange={(v) => handleUpdate("update_status", v)}
        onPriorityChange={(v) => handleUpdate("update_priority", v)}
        pageClassName="bg-[#FBF9FC]"
        avatar={
          <UserAvatar
            avatarUrl={complaint.customer_avatar_url}
            role={complaint.customer_role}
            gender={complaint.customer_gender}
            sizePx={176}
            fallback={initialsFor(complaint.name || "")}
            imgClassName="h-full w-full object-cover"
          />
        }
        actions={
          <>
            <button type="button" onClick={scrollToComposer} className={ticketButton.solid}>
              <CornerDownRight className="h-4 w-4" />
              Reply
            </button>
            {canAssign && !assignedToMe && (
              <button
                type="button"
                onClick={handleAssignToMe}
                disabled={assigning}
                className={ticketButton.outline}
              >
                {assigning ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserCheck className="h-4 w-4" />
                )}
                Assign to me
              </button>
            )}
            {complaint.assigned_to && (
              <span className="inline-flex items-center gap-2 pt-1 text-xs font-medium sm:min-h-11 sm:px-2 sm:pt-0">
                <UserCheck className="h-4 w-4 shrink-0" />
                {assignedToMe ? "Assigned to you" : `Assigned to ${assignee}`}
              </span>
            )}
          </>
        }
      />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_336px]">
        <div className="min-w-0 space-y-4">
          <CustomerLetter
            title="Original request"
            message={complaint.message}
            name={complaint.name || "Customer"}
            createdAt={complaint.created_at}
          />

          <section className="rounded-2xl border border-[#E4D3EC] bg-white p-5 sm:p-7">
            <CountHeading count={replies.length}>Conversation</CountHeading>
            <ConversationThread
              viewer="team"
              empty={{
                title: "No replies yet",
                detail: "Send the first reply below. The customer gets it by email and in the app.",
              }}
              messages={replies.map((reply) => {
                // `is_staff` is the truth; the name check only covers old
                // rows saved before the flag existed.
                const fromTeam =
                  reply.is_staff !== false &&
                  (reply.is_staff === true ||
                    !!(reply.staff_first_name || reply.staff_last_name))
                const staffName =
                  [reply.staff_first_name, reply.staff_last_name].filter(Boolean).join(" ") || "Support"
                const customerName =
                  [reply.customer_first_name, reply.customer_last_name].filter(Boolean).join(" ") ||
                  complaint.name ||
                  "Customer"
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
                      role={fromTeam ? "staff" : complaint.customer_role}
                      gender={fromTeam ? undefined : complaint.customer_gender}
                      sizePx={72}
                      fallback={initialsFor(author)}
                      imgClassName="h-full w-full object-cover"
                    />
                  ),
                }
              })}
            />
            {/* Staff sign as themselves, so the alias picker stays hidden. */}
            <section id="reply-composer-section" className="mt-6 border-t border-[#E4D3EC] pt-5">
              <ReplyComposer
                value={replyMessage}
                onChange={setReplyMessage}
                isInternal={isInternal}
                onIsInternalChange={setIsInternal}
                senderName={defaultSenderName}
                onSenderNameChange={() => {
                  /* alias picker disabled on staff console */
                }}
                defaultSenderName={defaultSenderName}
                sending={sending}
                onSend={handleSendReply}
                aiContext={`Replying to ${complaint.subject || "a customer enquiry"}.`}
                allowSenderPicker={false}
              />
            </section>
          </section>
        </div>

        <aside className="xl:sticky xl:top-4">
          <CustomerDetails
            email={complaint.email}
            phone={complaint.phone}
            facts={[
              { label: "Reference", value: reference },
              { label: "Received", value: `${formatDay(complaint.created_at)}, ${formatTime(complaint.created_at)}` },
              { label: "Category", value: complaint.category },
              {
                label: "Assigned to",
                value: [complaint.assigned_first_name, complaint.assigned_last_name].filter(Boolean).join(" "),
              },
              { label: "Resolved", value: complaint.resolved_at && formatDay(complaint.resolved_at) },
            ]}
          />
        </aside>
      </div>
    </div>
  )
}
