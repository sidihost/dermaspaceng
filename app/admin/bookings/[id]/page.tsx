'use client'

/**
 * Admin booking detail
 *
 * The page admins land on after tapping a row on /admin/bookings.
 * Mirrors the layout of the complaint / consultation detail pages so
 * the admin surface feels consistent: a left "what happened" column
 * and a right "what to do about it" actions column.
 *
 * Actions exposed here:
 *   • Confirm a pending booking
 *   • Mark a confirmed booking as completed (rolls into lifetime
 *     spend)
 *   • Mark as no-show
 *   • Cancel with optional reason
 *   • Override payment status (for offline cash payments etc.)
 *   • Edit the staff-facing notes
 */

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Clock,
  User,
  Mail,
  Phone,
  Loader2,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Ban,
  Trash2,
  Wallet,
  StickyNote,
  Receipt,
  CreditCard,
  History,
  UserCog,
  Tag,
  Send,
  Copy,
  Check,
  AlertTriangle,
  CalendarCheck,
  CalendarPlus,
  ChevronDown,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useNotify } from '@/components/shared/notify'
import { UserAvatar } from '@/components/shared/user-avatar'
import { ConfirmDialog } from '@/components/admin/confirm-dialog'
import { BookingSummaryCard } from '@/components/admin/booking-summary-card'
import { BookingAction, BookingEvent, BookingPanel } from '@/components/admin/booking-panel'

interface AdminBookingDetail {
  id: string
  user_id: string | null
  user: {
    role: string | null
    gender?: string | null
    first_name: string | null
    last_name: string | null
    email: string | null
    phone: string | null
    avatar_url: string | null
    created_at: string | null
    bookings_count: number
    total_spent_kobo: number
  }
  booking_reference: string
  location_id: string
  location_name: string
  location_address: string | null
  appointment_date: string
  appointment_time: string
  total_duration: number
  total_price_kobo: number
  customer_name: string
  customer_email: string
  customer_phone: string
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show'
  payment_status: 'unpaid' | 'paid' | 'refunded' | 'failed'
  payment_method: 'wallet' | 'paystack' | null
  payment_reference: string | null
  /**
   * Verbatim gateway response on the most recent failed attempt
   * (e.g. "insufficient_funds", "card declined"). Surfaced in the
   * "Why didn't it pay?" card so admins can act without logging in
   * to Paystack.
   */
  payment_failure_reason: string | null
  payment_failure_at: string | null
  payment_attempts: number | null
  notes: string | null
  cancellation_reason: string | null
  cancelled_at: string | null
  completed_at: string | null
  created_at: string
  // Single primary assignment + optional explicit price override.
  // The price_override_kobo (if non-null) replaces the per-service
  // sum on receipts and reports.
  assigned_staff_id: string | null
  assigned_staff: {
    id: string
    first_name: string | null
    last_name: string | null
    email: string | null
    avatar_url: string | null
  } | null
  price_override_kobo: number | null
  price_override_reason: string | null
  services: Array<{
    categoryName: string
    treatmentName: string
    duration: number
    priceKobo: number
  }>
}

interface StaffOption {
  id: string
  email: string
  first_name: string
  last_name: string
  role: 'staff' | 'admin'
}

function formatNaira(kobo: number): string {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(kobo / 100)
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-NG', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

function formatLongDate(iso: string): string {
  try {
    return new Date(`${iso}T00:00:00`).toLocaleDateString('en-NG', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  } catch {
    return iso
  }
}

const CONTACT =
  'flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-xl bg-[#F6EEF9] px-1 text-[12px] font-semibold text-[#7B2D8E] outline-none transition-colors hover:bg-[#EBDCF2] focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2'

export default function AdminBookingDetailPage() {
  const params = useParams<{ id: string }>()
  const router = useRouter()
  const notify = useNotify()

  const [booking, setBooking] = useState<AdminBookingDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [updating, setUpdating] = useState(false)

  // Cancel sheet state — admins almost always want to capture WHY a
  // booking was cancelled (no-show? customer requested? double-booked?)
  // so we collect a reason inline instead of a one-tap confirm.
  const [showCancelSheet, setShowCancelSheet] = useState(false)
  const [cancelReason, setCancelReason] = useState('')

  // Hard-delete sheet — different from cancel. Cancel keeps the row
  // for the customer's history; delete is for *bad* data (test rows,
  // duplicates, accidental bookings). Paid rows are double-gated.
  const [showDeleteSheet, setShowDeleteSheet] = useState(false)
  const [deleteReason, setDeleteReason] = useState('')
  const [deleting, setDeleting] = useState(false)

  // Notes editor — admins keep operational notes here (allergies,
  // special requests, "VIP — usually books with Franca"). Local-first
  // so typing is responsive; we only persist on Save.
  const [notes, setNotes] = useState('')
  const [notesDirty, setNotesDirty] = useState(false)

  // Staff roster (cached once per page load) for the assignment
  // dropdown and the "give access" picker.
  const [staffList, setStaffList] = useState<StaffOption[]>([])

  // Price override editor — local-first like notes so typing is
  // responsive; we persist on Save.
  const [overrideEnabled, setOverrideEnabled] = useState(false)
  const [overridePrice, setOverridePrice] = useState('')
  const [overrideReason, setOverrideReason] = useState('')

  const fetchBooking = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/bookings/${params.id}`, {
        cache: 'no-store',
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body?.error || 'Failed to load')
      }
      const body = (await res.json()) as { booking: AdminBookingDetail }
      setBooking(body.booking)
      setNotes(body.booking.notes || '')
      setNotesDirty(false)
      // Sync the price override editor with whatever's persisted —
      // displayed in naira, kept in kobo internally.
      if (
        body.booking.price_override_kobo !== null &&
        body.booking.price_override_kobo !== undefined
      ) {
        setOverrideEnabled(true)
        setOverridePrice(
          String(Math.round(body.booking.price_override_kobo / 100)),
        )
        setOverrideReason(body.booking.price_override_reason ?? '')
      } else {
        setOverrideEnabled(false)
        setOverridePrice('')
        setOverrideReason('')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load')
    } finally {
      setLoading(false)
    }
  }, [params.id])

  useEffect(() => {
    fetchBooking()
  }, [fetchBooking])

  // Load the staff roster once for the assignment dropdown. We only
  // need id + name + role here, but the existing endpoint returns
  // the full record — that's fine, it's a small payload.
  useEffect(() => {
    let cancelled = false
    fetch('/api/admin/staff', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => {
        if (cancelled || !b?.staff) return
        setStaffList(
          (b.staff as StaffOption[]).filter(
            (s) => s.role === 'staff' || s.role === 'admin',
          ),
        )
      })
      .catch(() => {
        /* roster fetch is non-blocking */
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Reminder state — drives the "Send recovery / rebook" actions in
  // the right column. We hold the last URL the API minted so the
  // admin can copy/paste it into WhatsApp if email isn't the right
  // channel for the customer (which happens often in NG).
  const [sendingReminder, setSendingReminder] =
    useState<null | 'recovery' | 'rebook'>(null)
  const [lastReminderUrl, setLastReminderUrl] = useState<string | null>(null)
  const [linkCopied, setLinkCopied] = useState(false)
  const [showRebookSheet, setShowRebookSheet] = useState(false)
  const [rebookMessage, setRebookMessage] = useState('')

  const sendReminder = useCallback(
    async (kind: 'recovery' | 'rebook', message?: string) => {
      if (!booking) return
      setSendingReminder(kind)
      try {
        const res = await fetch(
          `/api/admin/bookings/${booking.id}/remind`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ kind, message }),
          },
        )
        const body = await res.json().catch(() => ({}))
        if (!res.ok || !body?.ok) {
          throw new Error(body?.error || 'Could not send reminder.')
        }
        const url = body.recoveryUrl || body.rebookUrl || null
        setLastReminderUrl(url)
        notify.success(
          kind === 'recovery'
            ? 'Recovery link sent to customer'
            : 'Rebook nudge sent to customer',
          url ? 'Copy the link below to share via WhatsApp.' : undefined,
        )
      } catch (err) {
        notify.error(
          'Could not send reminder',
          err instanceof Error ? err.message : 'Please try again.',
        )
      } finally {
        setSendingReminder(null)
      }
    },
    [booking, notify],
  )

  const copyReminderLink = useCallback(async () => {
    if (!lastReminderUrl) return
    try {
      await navigator.clipboard.writeText(lastReminderUrl)
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 1500)
    } catch {
      /* clipboard unavailable — silent */
    }
  }, [lastReminderUrl])

  const patch = useCallback(
    async (
      payload: Record<string, unknown>,
      successMsg: string,
      successHint?: string,
    ) => {
      if (!booking) return
      setUpdating(true)
      try {
        const res = await fetch(`/api/admin/bookings/${booking.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        })
        const body = await res.json().catch(() => ({}))
        if (!res.ok) {
          throw new Error(body?.error || 'Could not update booking.')
        }
        if (body?.booking) {
          setBooking(body.booking)
          setNotes(body.booking.notes || '')
          setNotesDirty(false)
        }
        notify.success(successMsg, successHint)
      } catch (err) {
        notify.error(
          'Could not update booking',
          err instanceof Error ? err.message : 'Please try again.',
        )
      } finally {
        setUpdating(false)
      }
    },
    [booking, notify],
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[40vh]">
        <Loader2 className="w-6 h-6 text-[#7B2D8E] animate-spin" />
      </div>
    )
  }

  if (error || !booking) {
    return (
      <div className="max-w-md mx-auto mt-12 rounded-2xl border border-gray-200 bg-white p-8 text-center">
        <div className="w-12 h-12 rounded-full bg-[#7B2D8E]/10 flex items-center justify-center mx-auto mb-3">
          <AlertCircle className="w-5 h-5 text-[#7B2D8E]" />
        </div>
        <h2 className="text-base font-semibold text-gray-900 mb-1">
          Unable to load booking
        </h2>
        <p className="text-sm text-gray-500 mb-4">{error || 'Unknown error'}</p>
        <button
          type="button"
          onClick={() => router.push('/admin/bookings')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7B2D8E] text-white text-sm font-medium hover:bg-[#5A1D6A]"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to bookings
        </button>
      </div>
    )
  }

  const isTerminal =
    booking.status === 'completed' ||
    booking.status === 'cancelled' ||
    booking.status === 'no_show'

  return (
    <div className="space-y-5">
      {/* Breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <Link
          href="/admin/bookings"
          className="inline-flex items-center gap-1 text-gray-500 hover:text-[#7B2D8E] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Bookings
        </Link>
        <span className="text-gray-300">/</span>
        <span className="font-mono text-[#7B2D8E] font-semibold">
          {booking.booking_reference}
        </span>
      </div>

      <BookingSummaryCard
        booking={booking}
        longDate={formatLongDate(booking.appointment_date)}
        total={formatNaira(booking.total_price_kobo)}
        showUnassigned={!isTerminal}
      />

      {/* Two-column body. On mobile they stack. */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <BookingPanel
            icon={Receipt}
            title="Services"
            aside={`${booking.services.length} item${booking.services.length === 1 ? '' : 's'}`}
          >
            <ul className="divide-y divide-[#7B2D8E]/10">
              {booking.services.map((s, idx) => (
                <li key={`${s.treatmentName}-${idx}`} className="flex items-start justify-between gap-4 py-3 first:pt-0">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-snug text-gray-900">{s.treatmentName}</p>
                    <p className="mt-1 text-[12px] leading-snug text-gray-600">
                      {s.categoryName} · <span className="whitespace-nowrap">{s.duration} min</span>
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold leading-snug tabular-nums text-gray-900">
                    {formatNaira(s.priceKobo)}
                  </p>
                </li>
              ))}
            </ul>
            <div className="mt-1 flex items-center justify-between gap-3 rounded-xl bg-[#F6EEF9] px-3.5 py-3 text-sm">
              <span className="inline-flex items-center gap-1.5 text-gray-700">
                <Clock className="h-4 w-4 text-[#7B2D8E]" />
                {booking.total_duration} min total
              </span>
              <span className="font-semibold tabular-nums text-[#7B2D8E]">
                {formatNaira(booking.services.reduce((sum, s) => sum + s.priceKobo, 0))}
              </span>
            </div>
          </BookingPanel>

          {/* Client: who they are, then how to reach them in one tap. */}
          <section className="overflow-hidden rounded-2xl border border-[#7B2D8E]/15 bg-white">
            <div className="flex items-center gap-4 bg-[#F6EEF9] p-5">
              <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-[#7B2D8E] text-lg font-semibold text-white">
                <UserAvatar
                  avatarUrl={booking.user.avatar_url}
                  role={booking.user.role}
                  gender={booking.user.gender}
                  firstName={booking.user.first_name}
                  lastName={booking.user.last_name}
                  sizePx={112}
                  fallback={(booking.customer_name || 'U').charAt(0).toUpperCase()}
                  imgClassName="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="break-words text-base font-semibold leading-snug text-gray-900">
                  {booking.customer_name}
                </h2>
                <p className="mt-0.5 text-[12px] capitalize text-gray-600">{booking.user.role || 'customer'}</p>
              </div>
            </div>

            <dl className="grid grid-cols-2 divide-x divide-[#7B2D8E]/10 border-b border-[#7B2D8E]/10">
              <div className="px-5 py-3.5">
                <dt className="text-[12px] text-gray-600">Past visits</dt>
                <dd className="mt-0.5 text-base font-semibold tabular-nums text-gray-900">
                  {booking.user.bookings_count}
                </dd>
              </div>
              <div className="px-5 py-3.5">
                <dt className="text-[12px] text-gray-600">Lifetime spend</dt>
                <dd className="mt-0.5 text-base font-semibold tabular-nums text-[#7B2D8E]">
                  {formatNaira(booking.user.total_spent_kobo)}
                </dd>
              </div>
            </dl>

            <div className="p-5">
              <div className={cn('grid gap-2', booking.customer_phone ? 'grid-cols-3' : 'grid-cols-1')}>
                {booking.customer_phone && (
                  <>
                    <a href={`tel:${booking.customer_phone}`} className={CONTACT}>
                      <Phone className="h-[18px] w-[18px]" />
                      Call
                    </a>
                    <a
                      href={`https://wa.me/${booking.customer_phone.replace(/[^\d]/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className={CONTACT}
                    >
                      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="currentColor" aria-hidden="true">
                        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.149-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.077 4.487.71.306 1.262.489 1.694.626.712.226 1.36.194 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347zM12.057 21.785h-.005a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.889-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884zm8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.82 11.82 0 0 0-3.473-8.413z"/>
                      </svg>
                      WhatsApp
                    </a>
                  </>
                )}
                <a href={`mailto:${booking.customer_email}`} className={CONTACT}>
                  <Mail className="h-[18px] w-[18px]" />
                  Email
                </a>
              </div>
              <div className="mt-3.5 space-y-1 text-[13px] leading-relaxed text-gray-700">
                {booking.customer_phone && <p className="tabular-nums">{booking.customer_phone}</p>}
                <p className="[overflow-wrap:anywhere]">{booking.customer_email}</p>
              </div>
              {booking.user_id && (
                <Link
                  href={`/admin/users/${booking.user_id}`}
                  className="group mt-4 flex items-center justify-between gap-2 border-t border-[#7B2D8E]/10 pt-4 text-[13px] font-semibold text-[#7B2D8E]"
                >
                  Open full client profile
                  <ArrowLeft className="h-4 w-4 rotate-180 transition-transform motion-safe:group-hover:translate-x-0.5" />
                </Link>
              )}
            </div>
          </section>

          <BookingPanel icon={StickyNote} title="Internal notes" aside={notesDirty ? 'Unsaved changes' : undefined}>
            <textarea
              aria-label="Internal notes"
              value={notes}
              onChange={(e) => {
                setNotes(e.target.value)
                setNotesDirty(true)
              }}
              rows={4}
              placeholder="Allergies, special requests, follow-up needed…"
              className="w-full resize-none rounded-xl border border-transparent bg-[#FAF6FC] px-3.5 py-3 text-sm leading-relaxed text-gray-900 placeholder:text-gray-500 focus:border-[#7B2D8E] focus:ring-2 focus:ring-[#7B2D8E]/20 outline-none"
            />
            <div className="mt-2 flex items-center justify-between gap-3">
              <p className="text-[11.5px] text-gray-500">Only staff can see this</p>
              <div className="flex gap-1">
                {notesDirty && (
                  <button
                    type="button"
                    disabled={updating}
                    onClick={() => {
                      setNotes(booking.notes || '')
                      setNotesDirty(false)
                    }}
                    className="min-h-9 rounded-full px-3 text-xs font-semibold text-gray-600 hover:text-gray-900 disabled:opacity-40"
                  >
                    Discard
                  </button>
                )}
                <button
                  type="button"
                  disabled={!notesDirty || updating}
                  onClick={() =>
                  patch(
                    { action: 'set_notes', notes },
                    'Notes saved',
                    'Visible only to staff and admins.',
                  )
                }
                  className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-[#7B2D8E] px-4 text-xs font-semibold text-white outline-none transition-colors hover:bg-[#6B2278] focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 disabled:opacity-50"
                >
                  {updating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Save notes'}
                </button>
              </div>
            </div>
            {booking.cancellation_reason && (
              <div className="mt-4 rounded-xl bg-[#F6EEF9] px-3 py-2.5">
                <p className="text-[12px] font-semibold text-[#5A1D6A]">
                  Cancellation reason
                </p>
                <p className="text-sm text-gray-900 mt-0.5">
                  {booking.cancellation_reason}
                </p>
                {booking.cancelled_at && (
                  <p className="text-[11px] text-[#7B2D8E]/80 mt-0.5">
                    {formatDateTime(booking.cancelled_at)}
                  </p>
                )}
              </div>
            )}

            {booking.payment_failure_reason && booking.payment_status !== 'paid' && (
              <div className="mt-4 rounded-xl bg-[#F6EEF9] px-3 py-3 flex items-start gap-2.5">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#5A1D6A] text-white">
                  <AlertTriangle className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] font-semibold text-[#5A1D6A]">
                    Why payment didn&apos;t go through
                  </p>
                  <p className="text-sm text-gray-900 mt-0.5 break-words">
                    {booking.payment_failure_reason}
                  </p>
                  <p className="text-[11px] text-[#7B2D8E]/80 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {booking.payment_failure_at && (
                      <span>{formatDateTime(booking.payment_failure_at)}</span>
                    )}
                    {(booking.payment_attempts ?? 0) > 0 && (
                      <span>
                        &middot; {booking.payment_attempts}{' '}
                        {booking.payment_attempts === 1 ? 'attempt' : 'attempts'}
                      </span>
                    )}
                  </p>
                </div>
              </div>
            )}
          </BookingPanel>
        </div>

        <aside className="space-y-5">
          <BookingPanel icon={CalendarCheck} title="Manage booking">
            {booking.status === 'pending' && (
              <BookingAction
                icon={CheckCircle2}
                label="Confirm booking"
                hint="Holds the time and tells the customer"
                kind="main"
                disabled={updating}
                onClick={() =>
                    patch(
                      { action: 'set_status', status: 'confirmed' },
                      'Booking confirmed',
                    )
                  }
              />
            )}
            {(booking.status === 'pending' || booking.status === 'confirmed') && (
              <div className={booking.status === 'pending' ? 'mt-2' : undefined}>
                <BookingAction
                  icon={CheckCircle2}
                  label="Mark completed"
                  hint="Adds to lifetime spend"
                  kind={booking.status === 'confirmed' ? 'main' : 'side'}
                  disabled={updating}
                  onClick={() =>
                      patch(
                        { action: 'set_status', status: 'completed' },
                        'Booking marked as completed',
                      )
                    }
                />
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <BookingAction
                    icon={XCircle}
                    label="Mark no-show"
                    hint="They didn't arrive"
                    kind="side"
                    disabled={updating}
                    onClick={() => {
                      if (
                        confirm(
                          'Mark this appointment as a no-show? Slot remains used.',
                        )
                      ) {
                        patch(
                          { action: 'set_status', status: 'no_show' },
                          'Marked as no-show',
                        )
                      }
                    }}
                  />
                  <BookingAction
                    icon={Ban}
                    label="Cancel booking"
                    hint="Frees the time"
                    kind="side"
                    disabled={updating}
                    onClick={() => {
                      setCancelReason('')
                      setShowCancelSheet(true)
                    }}
                  />
                </div>
                {/* Delete is for duplicates and test rows only. Cancel keeps the
                    record. Paid bookings can't be deleted from here. */}
                <div className="mt-4 border-t border-[#7B2D8E]/10 pt-3.5">
                  <BookingAction
                    icon={Trash2}
                    label="Delete booking"
                    hint={
                      booking.payment_status === 'paid'
                        ? 'Paid bookings must be refunded first'
                        : 'For duplicates and test bookings'
                    }
                    kind="quiet"
                    disabled={updating || deleting || booking.payment_status === 'paid'}
                    onClick={() => {
                      setDeleteReason('')
                      setShowDeleteSheet(true)
                    }}
                  />
                </div>
              </div>
            )}
            {isTerminal && (
              <p className="rounded-xl bg-[#F6EEF9] px-3.5 py-3 text-[12.5px] leading-relaxed text-gray-700">
                This booking is closed and can&apos;t be changed. If they need another visit, make a new booking.
              </p>
            )}
          </BookingPanel>

          {(() => {
            const canSendRecovery =
              !isTerminal && booking.payment_status !== 'paid'
            const canSendRebook =
              booking.status === 'cancelled' || booking.status === 'no_show'
            if (!canSendRecovery && !canSendRebook) return null
            return (
              <BookingPanel
                icon={Send}
                title="Customer outreach"
                note={
                  canSendRecovery
                    ? 'Send a link that takes them straight back to payment. No need to pick again.'
                    : 'Invite them back with their treatments already chosen.'
                }
              >
                <div className="space-y-2">
                  {canSendRecovery && (
                    <BookingAction
                      icon={Send}
                      label={
                        sendingReminder === 'recovery'
                          ? 'Sending…'
                          : 'Send recovery link'
                      }
                      hint="By email and in the app"
                      kind="main"
                      disabled={sendingReminder !== null}
                      onClick={() => sendReminder('recovery')}
                    />
                  )}
                  {canSendRebook && (
                    <BookingAction
                      icon={Send}
                      label={
                        sendingReminder === 'rebook'
                          ? 'Sending…'
                          : 'Send rebook nudge'
                      }
                      hint="Opens booking with their treatments"
                      kind="main"
                      disabled={sendingReminder !== null}
                      onClick={() => {
                        setRebookMessage('')
                        setShowRebookSheet(true)
                      }}
                    />
                  )}
                </div>

                {/* Last minted link — let admins copy it into
                    WhatsApp / SMS so they're not locked into email
                    delivery. */}
                {lastReminderUrl && (
                  <div className="mt-3 rounded-xl bg-[#F6EEF9] px-3 py-2.5">
                    <p className="text-[12px] font-semibold text-[#4A1458]">
                      Shareable link
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <code className="block min-w-0 flex-1 break-all rounded-lg bg-white px-2 py-1.5 text-[11.5px] font-mono text-gray-700">
                        {lastReminderUrl}
                      </code>
                      <button
                        type="button"
                        onClick={copyReminderLink}
                        className="inline-flex items-center gap-1 rounded-full bg-[#7B2D8E] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#5A1D6A]"
                      >
                        {linkCopied ? (
                          <>
                            <Check className="w-3 h-3" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </BookingPanel>
            )
          })()}

          <BookingPanel
            icon={CreditCard}
            title="Payment"
            note="Record a cash payment or a refund here. Paystack payments update by themselves."
          >
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F6EEF9] p-1 min-[350px]:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
              {(['unpaid', 'paid', 'refunded', 'failed'] as const).map((p) => {
                const active = booking.payment_status === p
                return (
                  <button
                    key={p}
                    type="button"
                    aria-pressed={active}
                    disabled={updating || active}
                    onClick={() => {
                      if (
                        confirm(
                          `Set payment status to "${p}"? This is logged in the activity trail.`,
                        )
                      ) {
                        patch(
                          { action: 'set_payment_status', payment_status: p },
                          `Payment marked as ${p}`,
                        )
                      }
                    }}
                    className={cn(
                      'min-h-10 rounded-lg px-1 text-xs font-semibold capitalize outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#7B2D8E]',
                      active ? 'bg-[#7B2D8E] text-white' : 'text-[#4A1458] hover:bg-white disabled:opacity-50',
                    )}
                  >
                    {p}
                  </button>
                )
              })}
            </div>
            {booking.payment_reference && (
              <p className="mt-3 text-[11.5px] text-gray-600">
                Reference <span className="break-all font-mono text-gray-900">{booking.payment_reference}</span>
              </p>
            )}
          </BookingPanel>

          <BookingPanel
            icon={UserCog}
            title="Assigned staff"
            note="They get a notification and see this booking in their staff area."
          >
            <div className="relative flex items-center gap-3 rounded-xl border border-[#7B2D8E]/20 p-2.5 focus-within:border-[#7B2D8E] focus-within:ring-2 focus-within:ring-[#7B2D8E]/20">
              <span
                className={cn(
                  'grid h-9 w-9 shrink-0 place-items-center rounded-full text-[13px] font-semibold',
                  booking.assigned_staff
                    ? 'bg-[#7B2D8E] text-white'
                    : 'border border-dashed border-[#7B2D8E]/50 text-[#7B2D8E]',
                )}
              >
                {booking.assigned_staff ? (
                  (booking.assigned_staff.first_name || '?').charAt(0).toUpperCase()
                ) : (
                  <User className="h-4 w-4" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-sm font-semibold leading-snug text-gray-900">
                  {booking.assigned_staff
                    ? `${booking.assigned_staff.first_name ?? ''} ${booking.assigned_staff.last_name ?? ''}`.trim() || 'Assigned'
                    : 'Nobody yet'}
                </span>
                <span className="block text-[11.5px] leading-snug text-gray-600 [overflow-wrap:anywhere]">
                  {booking.assigned_staff?.email ?? (isTerminal ? 'Booking closed' : 'Tap to choose')}
                </span>
              </span>
              {!isTerminal && <ChevronDown className="h-4 w-4 shrink-0 text-[#7B2D8E]" />}
              {/* The phone's own picker, over the whole row. */}
              <select
                aria-label="Assigned staff"
                value={booking.assigned_staff_id ?? ''}
                disabled={updating || isTerminal}
                onChange={(e) => {
                  const next = e.target.value || null
                  if (next === booking.assigned_staff_id) return
                  patch(
                    { action: 'assign_staff', staff_id: next },
                    next ? 'Staff assigned' : 'Staff unassigned',
                    next
                      ? 'They were notified and can see this booking now.'
                      : undefined,
                  )
                }}
                className="absolute inset-0 h-full w-full cursor-pointer appearance-none text-base opacity-0 disabled:cursor-not-allowed"
              >
                <option value="">Nobody</option>
                {staffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.first_name} {s.last_name}
                    {s.role === 'admin' ? ' · admin' : ''}
                  </option>
                ))}
              </select>
            </div>
          </BookingPanel>

          <BookingPanel icon={Tag} title="Price and discount">
            <dl className="space-y-2 text-[13px]">
              <div className="flex items-baseline justify-between gap-3">
                <dt className="text-gray-600">Sum of services</dt>
                <dd className="font-semibold tabular-nums text-gray-900">
                  {formatNaira(booking.services.reduce((s, x) => s + x.priceKobo, 0))}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-3">
                <dt className="font-semibold text-gray-900">Charged total</dt>
                <dd className="text-lg font-semibold tabular-nums text-[#7B2D8E]">
                  {formatNaira(booking.total_price_kobo)}
                </dd>
              </div>
            </dl>
            <label className="mt-3.5 flex min-h-11 cursor-pointer items-center justify-between gap-3 border-t border-[#7B2D8E]/10 pt-3.5 text-[13px] font-medium text-gray-900 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50">
              Set a different total
              <input
                type="checkbox"
                role="switch"
                checked={overrideEnabled}
                disabled={updating || isTerminal}
                onChange={(e) => setOverrideEnabled(e.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className="flex h-6 w-11 shrink-0 items-center rounded-full bg-[#D9B8E6] p-0.5 transition-colors after:h-5 after:w-5 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-[#7B2D8E] peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-[#7B2D8E] peer-focus-visible:ring-offset-2"
              />
            </label>
            {overrideEnabled && (
              <div className="mt-3 space-y-3">
                <label className="block text-[12px] font-medium text-gray-700">
                  New total (₦)
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    step={100}
                    value={overridePrice}
                    onChange={(e) => setOverridePrice(e.target.value)}
                    placeholder="25000"
                    className="mt-1 w-full rounded-xl border border-[#7B2D8E]/20 px-3.5 py-2.5 text-sm text-gray-900 focus:border-[#7B2D8E] focus:ring-2 focus:ring-[#7B2D8E]/20 outline-none"
                  />
                </label>
                <label className="block text-[12px] font-medium text-gray-700">
                  Reason, kept in the log
                  <input
                    type="text"
                    value={overrideReason}
                    onChange={(e) => setOverrideReason(e.target.value)}
                    placeholder="VIP discount"
                    maxLength={500}
                    className="mt-1 w-full rounded-xl border border-[#7B2D8E]/20 px-3.5 py-2.5 text-sm text-gray-900 focus:border-[#7B2D8E] focus:ring-2 focus:ring-[#7B2D8E]/20 outline-none"
                  />
                </label>
              </div>
            )}
            {(booking.price_override_kobo !== null || overrideEnabled) && (
              <button
                type="button"
                disabled={updating || isTerminal}
                onClick={() => {
                    if (!confirm('Save this price change?')) return
                    if (!overrideEnabled) {
                      patch(
                        {
                          action: 'set_price_override',
                          price_kobo: null,
                          reason: null,
                        },
                        'Price override cleared',
                      )
                      return
                    }
                    const naira = parseInt(overridePrice, 10)
                    if (!Number.isFinite(naira) || naira < 0) {
                      notify.error(
                        'Invalid amount',
                        'Enter a number greater than or equal to 0.',
                      )
                      return
                    }
                    patch(
                      {
                        action: 'set_price_override',
                        price_kobo: naira * 100,
                        reason: overrideReason.trim() || null,
                      },
                      'Price override saved',
                      'Customer was notified.',
                    )
                  }}
                className="mt-3 w-full inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-[#7B2D8E] px-4 text-xs font-semibold text-white outline-none transition-colors hover:bg-[#6B2278] focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 disabled:opacity-50"
              >
                {updating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Save price'}
              </button>
            )}
            {booking.price_override_reason && (
              <p className="mt-2.5 text-[12px] leading-relaxed text-gray-600">{booking.price_override_reason}</p>
            )}
          </BookingPanel>

          <BookingPanel icon={History} title="Timeline">
            <ol>
              <BookingEvent icon={CalendarPlus} label="Booking created" time={formatDateTime(booking.created_at)} />
              {booking.payment_status === 'paid' && (
                <BookingEvent
                  icon={Wallet}
                  label={
                    booking.payment_method
                      ? `Payment received by ${booking.payment_method === 'paystack' ? 'Paystack' : 'wallet'}`
                      : 'Payment received'
                  }
                  time={formatDateTime(booking.created_at)}
                />
              )}
              {booking.completed_at && (
                <BookingEvent icon={Check} label="Completed" time={formatDateTime(booking.completed_at)} />
              )}
              {booking.cancelled_at && (
                <BookingEvent icon={Ban} label="Cancelled" time={formatDateTime(booking.cancelled_at)} ended />
              )}
            </ol>
          </BookingPanel>
        </aside>
      </div>

      {/* Cancel sheet */}
      {showCancelSheet && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center sm:justify-center">
          <button
            type="button"
            aria-label="Close"
            className="absolute inset-0 bg-black/40"
            onClick={() => setShowCancelSheet(false)}
          />
          <div className="relative w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl border border-gray-200 p-5">
            <h3 className="text-base font-semibold text-gray-900">
              Cancel this booking?
            </h3>
            <p className="text-sm text-gray-500 mt-1">
              The slot will be freed for other customers. The customer will be
              notified.
            </p>
            <label className="block mt-4 text-xs font-semibold text-gray-700">
              Reason (optional but recommended)
              <textarea
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                rows={3}
                placeholder="Customer requested · Branch closed for the day · Double-booked …"
                className="mt-1 w-full text-sm px-3 py-2.5 rounded-lg border border-gray-200 focus:border-[#7B2D8E] focus:ring-1 focus:ring-[#7B2D8E]/20 outline-none resize-none"
              />
            </label>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCancelSheet(false)}
                className="px-3 py-1.5 text-xs font-medium text-gray-700 hover:text-gray-900"
              >
                Keep booking
              </button>
              <button
                type="button"
                disabled={updating}
                onClick={async () => {
                  await patch(
                    {
                      action: 'set_status',
                      status: 'cancelled',
                      reason: cancelReason.trim() || null,
                    },
                    'Booking cancelled',
                    'The slot has been freed.',
                  )
                  setShowCancelSheet(false)
                }}
                className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-full bg-[#7B2D8E] px-4 text-xs font-semibold text-white outline-none transition-colors hover:bg-[#6B2278] focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 disabled:opacity-50"
              >
                {updating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Confirm cancellation'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete action card — separate from cancel. Hard-removes the
          row. We always require an admin to type a short reason so the
          activity_log entry has something useful to audit. */}
      <ConfirmDialog
        open={showDeleteSheet}
        variant="danger"
        title="Delete this booking?"
        description={
          <>
            This permanently removes{' '}
            <span className="font-medium text-gray-700">
              {booking.booking_reference}
            </span>{' '}
            from the database. Use this for duplicates, test rows, or accidental
            bookings — not regular cancellations.
          </>
        }
        confirmLabel="Delete permanently"
        cancelLabel="Keep booking"
        requireReason
        reasonLabel={
          <>
            Reason{' '}
            <span className="font-normal text-gray-400">
              (saved to the activity log)
            </span>
          </>
        }
        reasonPlaceholder="e.g. duplicate of DS-XXXXX, test row, customer-reported bad data"
        reasonValue={deleteReason}
        onReasonChange={setDeleteReason}
        loading={deleting}
        onCancel={() => setShowDeleteSheet(false)}
        onConfirm={async () => {
          setDeleting(true)
          setError('')
          try {
            const qp = new URLSearchParams({ reason: deleteReason.trim() })
            const res = await fetch(
              `/api/admin/bookings/${booking.id}?${qp.toString()}`,
              { method: 'DELETE' },
            )
            if (!res.ok) {
              const j = await res.json().catch(() => ({}))
              throw new Error(j?.error || 'Delete failed')
            }
            setShowDeleteSheet(false)
            router.replace('/admin/bookings?deleted=1')
          } catch (err) {
            notify.error(
              'Delete failed',
              err instanceof Error ? err.message : 'Please try again.',
            )
          } finally {
            setDeleting(false)
          }
        }}
      />
    </div>
  )
}
