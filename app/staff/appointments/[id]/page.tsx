"use client"

/**
 * Staff › Appointment detail
 *
 * Read-mostly view of a single booking the staff member is allowed
 * to see. If their access row in `staff_booking_access` carries
 * `can_edit = true` (or they're admin), they get the same status-
 * change controls the admin booking page exposes. Otherwise it's a
 * polished read-only profile so they can prepare for the visit.
 *
 * Visual rules are inherited from the staff dashboard: single
 * brand-purple, hairline borders, no gradients, no sparkle icons.
 */

import * as React from "react"
import { use as usePromise } from "react"
import Link from "next/link"
import useSWR, { mutate } from "swr"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  User,
  Mail,
  Phone,
  Loader2,
  CheckCircle2,
  XCircle,
  Ban,
  Wallet,
  StickyNote,
  Receipt,
  ShieldCheck,
  Star,
  ThumbsUp,
  ThumbsDown,
  MessageSquareQuote,
  ExternalLink,
  Pencil,
  Save,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useNotify } from "@/components/shared/notify"
import { UserAvatar } from "@/components/shared/user-avatar"

interface StaffReview {
  rating: number
  cleanlinessRating: number | null
  staffRating: number | null
  valueRating: number | null
  body: string | null
  wouldRecommend: boolean | null
  createdAt: string
  updatedAt: string
}

interface StaffBooking {
  id: string
  booking_reference: string
  appointment_date: string
  appointment_time: string
  customer_name: string
  customer_email: string | null
  customer_phone: string | null
  customer_avatar_url: string | null
  customer_role?: string | null
  customer_gender?: string | null
  location_name: string
  status: string
  payment_status: string
  total_price_kobo: number
  notes: string | null
  can_edit: boolean
  access_role: "assigned" | "granted" | "readonly"
  services: Array<{
    categoryName: string | null
    treatmentName: string
    duration: number
    priceKobo: number
  }>
  review: StaffReview | null
}

const fetcher = (u: string) =>
  fetch(u).then((r) => {
    if (!r.ok) throw new Error("Failed to load")
    return r.json()
  })

function formatNaira(kobo: number): string {
  return `NGN ${(kobo / 100).toLocaleString("en-NG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function formatLongDate(iso: string): string {
  return new Date(`${iso}T00:00:00`).toLocaleDateString("en-NG", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  })
}

export default function StaffAppointmentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = usePromise(params)
  const router = useRouter()
  const notify = useNotify()
  const { data, error, isLoading } = useSWR<{ booking: StaffBooking }>(
    `/api/staff/appointments/${id}`,
    fetcher,
    { revalidateOnFocus: false },
  )
  const [updating, setUpdating] = React.useState(false)
  const [noShowOpen, setNoShowOpen] = React.useState(false)
  const [cancelOpen, setCancelOpen] = React.useState(false)
  const [cancelReason, setCancelReason] = React.useState("")
  const [editingNotes, setEditingNotes] = React.useState(false)
  const [notesDraft, setNotesDraft] = React.useState("")

  const booking = data?.booking

  React.useEffect(() => {
    if (booking) {
      setNotesDraft(booking.notes ?? "")
    }
  }, [booking])

  async function patch(action: string, payload: Record<string, unknown> = {}) {
    if (!booking) return
    setUpdating(true)
    try {
      const res = await fetch(`/api/staff/appointments/${booking.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...payload }),
      })
      const body = await res.json()
      if (!res.ok) {
        notify.error("Could not update", body.error || "Try again.")
        return
      }
      await mutate(`/api/staff/appointments/${booking.id}`)
      notify.success("Saved", "Booking updated.")
    } finally {
      setUpdating(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex h-[60vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-[#7B2D8E]" />
      </div>
    )
  }

  if (error || !booking) {
    return (
      <div className="space-y-4">
        <Link
          href="/staff/appointments"
          className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-[#7B2D8E]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to appointments
        </Link>
        <div className="rounded-2xl border border-derma-500 bg-derma-200 p-5 text-sm text-derma-950 font-semibold">
          We couldn&apos;t load this booking. It may have been moved or
          you might not have access.
        </div>
      </div>
    )
  }

  const isTerminal =
    booking.status === "completed" ||
    booking.status === "cancelled" ||
    booking.status === "no_show"

  return (
    <div className="space-y-4">
      {/* Back link */}
      <button
        onClick={() => router.back()}
        className="group inline-flex items-center gap-1.5 text-sm font-medium text-gray-500 hover:text-[#7B2D8E] transition-colors"
      >
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white ring-1 ring-gray-200 transition-all group-hover:ring-[#7B2D8E]/30 group-hover:bg-[#7B2D8E]/5">
          <ArrowLeft className="h-4 w-4" />
        </span>
        Back
      </button>

      {/* Hero — booking reference, appointment headline, status pill */}
      <section className="relative overflow-hidden rounded-2xl border border-gray-100 bg-white">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-[#7B2D8E]" aria-hidden />
        <div className="relative p-4 sm:p-5">
          <div className="flex items-start gap-3.5 sm:gap-4">
            {/* Real customer avatar — falls back to brand-purple initials
                for walk-ins or seeded accounts that haven't picked a
                portrait yet. */}
            <span className="flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#7B2D8E] text-base sm:text-lg font-bold uppercase text-white ring-2 ring-[#7B2D8E]/15">
              <UserAvatar
                avatarUrl={booking.customer_avatar_url}
                role={booking.customer_role}
                gender={booking.customer_gender}
                sizePx={112}
                fallback={
                  (booking.customer_name || "?")
                    .trim()
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join("")
                    .toUpperCase() || "?"
                }
                imgClassName="h-full w-full object-cover"
              />
            </span>
            <div className="flex flex-col gap-1 min-w-0 flex-1">
              <span className="inline-flex items-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.18em] text-[#7B2D8E]">
                <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#7B2D8E]" aria-hidden />
                Appointment
                <span className="font-mono text-gray-400 normal-case tracking-normal">
                  · {booking.booking_reference}
                </span>
              </span>
              <h1 className="text-xl sm:text-[22px] font-semibold leading-tight text-gray-900 tracking-tight text-balance">
                {booking.customer_name}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FBF9FC] px-2.5 py-1 text-xs font-medium text-gray-700 ring-1 ring-gray-100">
                  <Calendar className="h-3.5 w-3.5 text-[#7B2D8E]" />
                  {formatLongDate(booking.appointment_date)}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#FBF9FC] px-2.5 py-1 text-xs font-medium text-gray-700 ring-1 ring-gray-100">
                  <Clock className="h-3.5 w-3.5 text-[#7B2D8E]" />
                  {booking.appointment_time}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 flex-wrap border-t border-gray-100 pt-3.5">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider ring-1 ${
                  booking.status === "confirmed"
                    ? "bg-[#7B2D8E]/10 text-[#7B2D8E] ring-[#7B2D8E]/25"
                    : booking.status === "completed"
                      ? "bg-[#7B2D8E] text-white ring-[#7B2D8E]"
                      : booking.status === "cancelled" || booking.status === "no_show"
                        ? "bg-derma-200 text-derma-950 ring-derma-500 font-semibold"
                        : "bg-derma-100 text-derma-900 ring-derma-400 font-semibold"
                }`}
              >
                <span
                  className={`inline-block h-1.5 w-1.5 rounded-full ${
                    booking.status === "completed" ? "bg-white" : "bg-current"
                  }`}
                  aria-hidden
                />
                {booking.status}
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider ring-1 ${
                  booking.payment_status === "paid"
                    ? "bg-[#7B2D8E]/10 text-[#7B2D8E] ring-[#7B2D8E]/25"
                    : "bg-gray-50 text-gray-600 ring-gray-200"
                }`}
              >
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
                {booking.payment_status}
              </span>
              {booking.access_role === "granted" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 text-gray-600 px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider">
                  Shared
                </span>
              )}
              {booking.access_role === "readonly" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 text-gray-600 px-2 py-1 text-[10.5px] font-semibold uppercase tracking-wider">
                  View only
                </span>
              )}
            </div>
            <Link
              href={`/booking/${encodeURIComponent(booking.booking_reference)}`}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#7B2D8E]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#7B2D8E] hover:bg-[#7B2D8E]/5 transition-colors"
            >
              <Receipt className="h-3.5 w-3.5" />
              Official Receipt
              <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        {/* Left column */}
        <div className="space-y-4">
          {/* Customer */}
          <section className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5">
            <SectionHeader icon={<User className="w-4 h-4" />} title="Customer" />
            <div className="mt-3.5 grid sm:grid-cols-2 gap-3">
              <Field icon={<User className="w-4 h-4" />} label="Name" value={booking.customer_name} />
              <Field
                icon={<Mail className="w-4 h-4" />}
                label="Email"
                value={booking.customer_email ?? "—"}
              />
              <Field
                icon={<Phone className="w-4 h-4" />}
                label="Phone"
                value={booking.customer_phone ?? "—"}
              />
              <Field
                icon={<MapPin className="w-4 h-4" />}
                label="Location"
                value={booking.location_name}
              />
            </div>
          </section>

          {/* Services */}
          <section className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5">
            <SectionHeader icon={<Receipt className="w-4 h-4" />} title="Services" />
            <ul className="mt-4 space-y-2">
              {booking.services.map((s, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between gap-3 rounded-xl border border-gray-100 bg-[#FBF9FC] px-3.5 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-[#7B2D8E] ring-1 ring-[#7B2D8E]/12"
                      aria-hidden
                    >
                      <Receipt className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-gray-900 truncate">
                        {s.treatmentName}
                      </p>
                      <p className="text-[11.5px] text-gray-500">
                        {s.categoryName || "Service"} · {s.duration} min
                      </p>
                    </div>
                  </div>
                  <p className="text-sm font-semibold tabular-nums text-gray-900 flex-shrink-0">
                    {formatNaira(s.priceKobo)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="mt-4 flex items-center justify-between rounded-xl bg-[#7B2D8E]/[0.06] px-4 py-3 ring-1 ring-[#7B2D8E]/10">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#7B2D8E]">
                Total
              </span>
              <span className="text-lg font-bold tabular-nums text-[#7B2D8E]">
                {formatNaira(booking.total_price_kobo)}
              </span>
            </div>
          </section>

          {/* Notes */}
          {(booking.notes || booking.can_edit) && (
            <section className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <SectionHeader icon={<StickyNote className="w-4 h-4" />} title="Notes" />
                {booking.can_edit && !editingNotes && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setNotesDraft(booking.notes ?? "")
                      setEditingNotes(true)
                    }}
                    className="gap-1.5 border-gray-200 text-xs"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {booking.notes ? "Edit" : "Add note"}
                  </Button>
                )}
              </div>
              {editingNotes ? (
                <div className="mt-4 space-y-3">
                  <Textarea
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    rows={4}
                    maxLength={5000}
                    placeholder="Preparation notes, skin sensitivities, room requests..."
                    className="border-gray-200 focus-visible:ring-[#7B2D8E]/30"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingNotes(false)}
                      disabled={updating}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={updating}
                      onClick={async () => {
                        await patch("set_notes", { notes: notesDraft })
                        setEditingNotes(false)
                      }}
                      className="gap-1.5 bg-[#7B2D8E] hover:bg-[#5A1D6A] text-white"
                    >
                      {updating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                      Save notes
                    </Button>
                  </div>
                </div>
              ) : booking.notes ? (
                <p className="mt-4 rounded-xl bg-[#FBF9FC] border border-gray-100 p-4 text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                  {booking.notes}
                </p>
              ) : (
                <p className="mt-3 text-xs text-gray-500">No appointment notes added yet.</p>
              )}
            </section>
          )}

          {/* Customer review — only present once the customer has
              actually submitted feedback through the receipt page. The
              card stays read-only on the staff side; we don't allow
              editing customer reviews here. */}
          {booking.review ? (
            <CustomerReviewCard review={booking.review} />
          ) : booking.status === "completed" ? (
            <section className="rounded-2xl border border-dashed border-gray-200 bg-white p-4 sm:p-5">
              <SectionHeader
                icon={<MessageSquareQuote className="w-4 h-4" />}
                title="Customer review"
              />
              <p className="mt-2 text-[12.5px] text-gray-500 leading-relaxed">
                The customer hasn&apos;t left a review yet. They can do
                so any time from their booking receipt.
              </p>
            </section>
          ) : null}
        </div>

        {/* Right column — actions */}
        <div className="space-y-4 lg:sticky lg:top-5 lg:self-start">
          <section className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5">
            <SectionHeader
              icon={<ShieldCheck className="w-4 h-4" />}
              title={booking.can_edit ? "Status" : "Access"}
            />
            <p className="mt-2 mb-4 text-[11.5px] text-gray-500 leading-relaxed">
              {booking.can_edit
                ? "Update the appointment status. The customer is notified instantly."
                : "You have view-only access to this booking. Ask an admin for edit rights to change the status."}
            </p>

            {!booking.can_edit ? (
              <div className="rounded-lg bg-gray-50 border border-gray-200 px-3 py-2.5 text-[12.5px] text-gray-600">
                Read-only — you can prepare for the visit and view the receipt, but cannot change
                status, payment or notes.
              </div>
            ) : isTerminal ? (
              <div className="rounded-lg bg-gray-50 border border-gray-200 px-3 py-2.5 text-[12.5px] text-gray-600">
                This booking is finalised and locked. Contact an admin if you
                need to reopen it.
              </div>
            ) : (
              <div className="grid gap-2">
                {booking.status !== "confirmed" && (
                  <Button
                    onClick={() => patch("set_status", { status: "confirmed" })}
                    disabled={updating}
                    className="w-full justify-start gap-2 bg-[#7B2D8E] hover:bg-[#5A1D6A] text-white"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Mark confirmed
                  </Button>
                )}
                <Button
                  onClick={() => patch("set_status", { status: "completed" })}
                  disabled={updating}
                  className="w-full justify-start gap-2 bg-[#7B2D8E] hover:bg-[#5A1D6A] text-white"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Mark completed
                </Button>
                <Button
                  onClick={() => setNoShowOpen(true)}
                  disabled={updating}
                  variant="outline"
                  className="w-full justify-start gap-2 border-derma-400 text-derma-900 hover:bg-derma-100 font-semibold"
                >
                  <Ban className="w-4 h-4" />
                  Mark no-show
                </Button>
                <Button
                  onClick={() => {
                    setCancelReason("")
                    setCancelOpen(true)
                  }}
                  disabled={updating}
                  variant="outline"
                  className="w-full justify-start gap-2 border-derma-500 text-derma-950 hover:bg-derma-200 font-semibold"
                >
                  <XCircle className="w-4 h-4" />
                  Cancel booking
                </Button>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5">
            <SectionHeader icon={<Wallet className="w-4 h-4" />} title="Payment" />
            <div className="mt-3.5 rounded-xl bg-[#7B2D8E]/[0.06] p-3.5 ring-1 ring-[#7B2D8E]/10">
              <p className="text-[10.5px] font-bold uppercase tracking-wider text-[#7B2D8E]/70">
                Total charged
              </p>
              <p className="mt-0.5 text-xl font-bold tabular-nums text-[#7B2D8E]">
                {formatNaira(booking.total_price_kobo)}
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between rounded-xl border border-gray-100 px-3.5 py-3">
              <span className="text-[11.5px] font-medium text-gray-500">Status</span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider ring-1 ${
                  booking.payment_status === "paid"
                    ? "bg-[#7B2D8E]/10 text-[#7B2D8E] ring-[#7B2D8E]/25"
                    : "bg-gray-50 text-gray-600 ring-gray-200"
                }`}
              >
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
                {booking.payment_status}
              </span>
            </div>
            {booking.can_edit && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                {booking.payment_status !== "paid" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={updating}
                    onClick={() => patch("set_payment_status", { payment_status: "paid" })}
                    className="border-[#7B2D8E]/30 text-[#7B2D8E] hover:bg-[#7B2D8E]/5 text-xs"
                  >
                    Mark paid
                  </Button>
                )}
                {booking.payment_status !== "unpaid" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={updating}
                    onClick={() => patch("set_payment_status", { payment_status: "unpaid" })}
                    className="border-gray-200 text-gray-700 hover:bg-gray-50 text-xs"
                  >
                    Mark unpaid
                  </Button>
                )}
              </div>
            )}
            <Link
              href={`/booking/${encodeURIComponent(booking.booking_reference)}`}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-gray-200 px-3 py-2 text-xs font-semibold text-gray-700 hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E] transition-colors"
            >
              <Receipt className="h-3.5 w-3.5" />
              View customer receipt
            </Link>
          </section>

          <section className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5">
            <SectionHeader icon={<Calendar className="w-4 h-4" />} title="When" />
            <div className="mt-4 space-y-3">
              <Field
                icon={<Calendar className="w-4 h-4" />}
                label="Date"
                value={formatLongDate(booking.appointment_date)}
              />
              <Field
                icon={<Clock className="w-4 h-4" />}
                label="Time"
                value={booking.appointment_time}
              />
            </div>
          </section>
        </div>
      </div>

      {/* No-show confirmation dialog */}
      <Dialog open={noShowOpen} onOpenChange={setNoShowOpen}>
        <DialogContent className="max-w-md border-gray-200 bg-white">
          <DialogHeader>
            <DialogTitle>Mark as no-show?</DialogTitle>
            <DialogDescription>
              This marks {booking.customer_name}&apos;s appointment ({booking.booking_reference}) as a no-show and notifies the client.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNoShowOpen(false)} disabled={updating}>
              Keep booking
            </Button>
            <Button
              disabled={updating}
              onClick={async () => {
                await patch("set_status", { status: "no_show" })
                setNoShowOpen(false)
              }}
              className="bg-[#7B2D8E] hover:bg-[#5A1D6A] text-white"
            >
              {updating ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              Confirm no-show
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cancel booking dialog */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="max-w-md border-gray-200 bg-white">
          <DialogHeader>
            <DialogTitle>Cancel booking</DialogTitle>
            <DialogDescription>
              Cancel {booking.customer_name}&apos;s appointment ({booking.booking_reference}). The customer will receive a cancellation notice.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="staff-cancel-reason">Cancellation reason (optional)</Label>
            <Textarea
              id="staff-cancel-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="e.g. Client called to reschedule..."
              className="border-gray-200 focus-visible:ring-[#7B2D8E]/30"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelOpen(false)} disabled={updating}>
              Keep booking
            </Button>
            <Button
              disabled={updating}
              onClick={async () => {
                await patch("set_status", { status: "cancelled", reason: cancelReason.trim() })
                setCancelOpen(false)
              }}
              className="bg-[#7B2D8E] hover:bg-[#5A1D6A] text-white"
            >
              {updating ? <Loader2 className="h-4 w-4 animate-spin mr-1.5" /> : null}
              Confirm cancellation
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function StaticStars({ value, size = "md" }: { value: number; size?: "sm" | "md" }) {
  const dim = size === "sm" ? "w-3.5 h-3.5" : "w-4 h-4"
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`${value} out of 5 stars`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          className={`${dim} ${
            n <= value
              ? "fill-primary text-primary"
              : "fill-gray-100 text-gray-300"
          }`}
        />
      ))}
    </span>
  )
}

function FacetSummary({
  label,
  value,
}: {
  label: string
  value: number | null
}) {
  return (
    <div className="rounded-xl border border-gray-100 bg-[#FBF9FC] px-3 py-2 text-center">
      <p className="text-[10.5px] font-bold uppercase tracking-wider text-gray-500">
        {label}
      </p>
      <div className="mt-1 flex items-center justify-center">
        {value ? (
          <StaticStars value={value} size="sm" />
        ) : (
          <span className="text-[11px] text-gray-400">—</span>
        )}
      </div>
    </div>
  )
}

function CustomerReviewCard({ review }: { review: StaffReview }) {
  const submitted = new Date(review.createdAt).toLocaleDateString("en-NG", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })
  return (
    <section className="rounded-2xl border border-gray-100 bg-white p-5 sm:p-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <SectionHeader
            icon={<MessageSquareQuote className="w-4 h-4" />}
            title="Customer review"
          />
          <p className="mt-1.5 text-[11.5px] text-gray-500">
            Submitted {submitted}
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full bg-[#FBF9FC] px-3 py-1.5 ring-1 ring-gray-100">
          <StaticStars value={review.rating} />
          <span className="text-sm font-semibold text-gray-900 tabular-nums">
            {review.rating}.0
          </span>
        </div>
      </header>

      {(review.cleanlinessRating ||
        review.staffRating ||
        review.valueRating) && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <FacetSummary label="Cleanliness" value={review.cleanlinessRating} />
          <FacetSummary label="Our team" value={review.staffRating} />
          <FacetSummary label="Value" value={review.valueRating} />
        </div>
      )}

      {review.body && (
        <blockquote className="mt-3 rounded-xl bg-[#FBF9FC] border border-gray-100 p-3 text-[13px] text-gray-700 leading-relaxed whitespace-pre-wrap">
          {review.body}
        </blockquote>
      )}

      {review.wouldRecommend !== null && (
        <p className="mt-3 inline-flex items-center gap-1.5 text-[12px] font-medium">
          {review.wouldRecommend ? (
            <>
              <ThumbsUp className="h-3.5 w-3.5 text-[#7B2D8E]" />
              <span className="text-[#7B2D8E]">Would recommend us</span>
            </>
          ) : (
            <>
              <ThumbsDown className="h-3.5 w-3.5 text-derma-950 font-semibold" />
              <span className="text-derma-950 font-semibold">Would not recommend</span>
            </>
          )}
        </p>
      )}
    </section>
  )
}

function SectionHeader({
  icon,
  title,
}: {
  icon: React.ReactNode
  title: string
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#7B2D8E]/10 text-[#7B2D8E] ring-1 ring-[#7B2D8E]/12">
        {icon}
      </span>
      <h2 className="text-[15px] font-semibold text-gray-900 tracking-tight">
        {title}
      </h2>
    </div>
  )
}

function Field({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode
  label: string
  value: string
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-gray-100 bg-[#FBF9FC] px-3.5 py-3">
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-white text-[#7B2D8E] ring-1 ring-[#7B2D8E]/12 flex-shrink-0">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[10.5px] font-bold uppercase tracking-wider text-gray-500">
          {label}
        </p>
        <p className="text-[13.5px] font-medium text-gray-900 break-words leading-snug">
          {value}
        </p>
      </div>
    </div>
  )
}
