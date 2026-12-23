"use client"

/**
 * Staff › Consultation detail page.
 *
 * Replaces the in-list modal with a real route so staff can deep-link
 * to a single consultation, share it with a colleague, or open it in a
 * new tab. Reuses the same admin GET endpoint
 * (`/api/admin/consultations/[id]`) which `requireAdminOrStaff`
 * already authorises, plus the existing PUT on
 * `/api/admin/consultations` for status / notes updates.
 *
 * Visual rules: brand purple (#7B2D8E), hairline borders, no shadows.
 */

import * as React from "react"
import { use as usePromise } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import useSWR, { mutate } from "swr"
import { ArrowLeft, Loader2 } from "lucide-react"
import { ConsultationProgress, ConsultationRequest, ConsultationStage } from "@/components/consultation/consultation-detail"
import { DetailField, DetailPanel } from "@/components/shared/detail-page"
import { branchLabel, parseAppointment } from "@/lib/consultation-when"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { useNotify } from "@/components/shared/notify"
import { UserAvatar } from "@/components/shared/user-avatar"

interface Consultation {
  id: number
  name: string | null
  first_name: string | null
  last_name: string | null
  email: string
  phone: string | null
  location: string | null
  concerns: string[] | string | null
  message: string | null
  notes: string | null
  admin_notes: string | null
  status: string
  scheduled_at: string | null
  appointment_date: string | null
  appointment_time: string | null
  created_at: string
  customer_avatar_url?: string | null
  customer_role?: string | null
  customer_gender?: string | null
}

const fetcher = (u: string) =>
  fetch(u).then((r) => {
    if (!r.ok) throw new Error("Failed to load")
    return r.json()
  })

function displayName(c: Consultation): string {
  const composed = [c.first_name, c.last_name].filter(Boolean).join(" ").trim()
  return composed || c.name || "Anonymous"
}

function displayConcerns(c: Consultation): string[] {
  if (!c.concerns) return []
  if (Array.isArray(c.concerns)) return c.concerns
  try {
    const parsed = JSON.parse(String(c.concerns))
    return Array.isArray(parsed) ? parsed : [String(c.concerns)]
  } catch {
    return [String(c.concerns)]
  }
}

function initialsFor(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0])
      .join("")
      .toUpperCase() || "?"
  )
}

export default function StaffConsultationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = usePromise(params)
  const router = useRouter()
  const notify = useNotify()
  const { data, error, isLoading } = useSWR<{ consultation: Consultation }>(
    `/api/admin/consultations/${id}`,
    fetcher,
    { revalidateOnFocus: false },
  )
  const [note, setNote] = React.useState("")
  const [savingNote, setSavingNote] = React.useState(false)
  const [updating, setUpdating] = React.useState<string | null>(null)

  const consultation = data?.consultation

  async function setStatus(next: string) {
    if (!consultation) return
    setUpdating(next)
    try {
      const res = await fetch("/api/admin/consultations", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consultationId: consultation.id,
          action: "update_status",
          value: next,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        notify.error("Could not update", body.error || "Try again.")
        return
      }
      await mutate(`/api/admin/consultations/${id}`)
      notify.success("Updated", `Marked as ${next}.`)
    } finally {
      setUpdating(null)
    }
  }

  async function saveNote() {
    if (!consultation || !note.trim()) return
    setSavingNote(true)
    try {
      const res = await fetch("/api/admin/consultations", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          consultationId: consultation.id,
          action: "add_notes",
          notes: note.trim(),
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        notify.error("Could not save note", body.error || "Try again.")
        return
      }
      setNote("")
      await mutate(`/api/admin/consultations/${id}`)
      notify.success("Saved", "Internal note attached.")
    } finally {
      setSavingNote(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#7B2D8E]" />
      </div>
    )
  }

  if (error || !consultation) {
    return (
      <div className="space-y-4">
        <Link
          href="/staff/consultations"
          className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-[#7B2D8E]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to consultations
        </Link>
        <div className="rounded-2xl border border-rose-100 bg-rose-50 p-5 text-sm text-rose-900">
          We couldn&apos;t load this consultation. It may have been removed
          or you may not have access.
        </div>
      </div>
    )
  }

  const name = displayName(consultation)
  const concerns = displayConcerns(consultation)
  const when = parseAppointment(consultation.scheduled_at ?? consultation.appointment_date, consultation.appointment_time)
  const internalNote = consultation.admin_notes
  const nextActions: Array<{ value: string; label: string }> = []
  if (consultation.status === "pending") {
    nextActions.push({ value: "confirmed", label: "Confirm" })
    nextActions.push({ value: "cancelled", label: "Cancel" })
  } else if (consultation.status === "confirmed") {
    nextActions.push({ value: "completed", label: "Mark completed" })
    nextActions.push({ value: "cancelled", label: "Cancel" })
  }

  return (
    <div className="mx-auto max-w-5xl space-y-4 pb-10 text-gray-900 [--primary:var(--derma-purple)]">
      <button
        type="button"
        onClick={() => router.back()}
        className="inline-flex cursor-pointer items-center gap-2 text-sm text-gray-500 transition-colors hover:text-primary"
      >
        <ArrowLeft className="h-4 w-4" />
        Back
      </button>

      <ConsultationStage
        role="staff"
        scheduledAtFallback={!consultation.appointment_date && Boolean(consultation.scheduled_at)}
        eyebrow={`Consultation · #${consultation.id}`}
        name={name}
        avatar={
          <UserAvatar
            avatarUrl={consultation.customer_avatar_url}
            firstName={consultation.first_name}
            lastName={consultation.last_name}
            role={consultation.customer_role}
            gender={consultation.customer_gender}
            sizePx={152}
            fallback={initialsFor(name)}
            imgClassName="h-full w-full object-cover"
          />
        }
        status={consultation.status}
        when={when}
        branch={branchLabel(consultation.location)}
      />

      <ConsultationProgress role="staff" status={consultation.status} createdAt={consultation.created_at} when={when}>
        {nextActions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {nextActions.map((a) => (
              <Button
                key={a.value}
                size="sm"
                variant={a.value === "cancelled" ? "outline" : "default"}
                className="rounded-full px-4 text-xs shadow-none"
                disabled={updating !== null}
                onClick={() => setStatus(a.value)}
              >
                {updating === a.value && <Loader2 className="h-4 w-4 animate-spin" />}
                {a.label}
              </Button>
            ))}
          </div>
        )}
      </ConsultationProgress>

      <div className="grid items-start gap-4 sm:gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4 sm:space-y-5">
          <ConsultationRequest title="Customer message" concernsTitle="Concerns" concerns={concerns} note={consultation.message} />

          <DetailPanel title="Add internal note">
            {internalNote && (
              <div><h3 className="mb-2 text-sm font-semibold">Internal notes</h3><p className="mb-5 whitespace-pre-wrap text-sm leading-relaxed text-gray-700 [overflow-wrap:anywhere]">{internalNote}</p></div>
            )}
            <Label htmlFor="consultation-note" className="text-sm font-normal text-gray-500">
              Visible to staff and admin only
            </Label>
            <Textarea
              id="consultation-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Allergies, prep notes, follow-up reminders..."
              rows={4}
              className="mt-2 rounded-xl border-gray-200 shadow-none"
            />
            <Button size="sm" onClick={saveNote} disabled={!note.trim() || savingNote} className="mt-3 rounded-full px-5 text-xs shadow-none">
              {savingNote ? <Loader2 className="h-4 w-4 animate-spin" /> : "Save note"}
            </Button>
          </DetailPanel>
        </div>

        <DetailPanel title="Customer">
          <dl>
            <DetailField label="Email"><a className="hover:text-primary hover:underline" href={`mailto:${consultation.email}`}>{consultation.email}</a></DetailField>
            <DetailField label="Phone">{consultation.phone && <a className="hover:text-primary hover:underline" href={`tel:${consultation.phone}`}>{consultation.phone}</a>}</DetailField>
            <DetailField label="Preferred location">{branchLabel(consultation.location)}</DetailField>
          </dl>
        </DetailPanel>
      </div>
    </div>
  )
}
