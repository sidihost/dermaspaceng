import { Clock, MapPin, UserCog } from 'lucide-react'
import { cn } from '@/lib/utils'
import { LogoButterfly } from '@/components/previews/preview-parts'
import { UserAvatar } from '@/components/shared/user-avatar'

type BookingStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'no_show'
type PaymentStatus = 'unpaid' | 'paid' | 'refunded' | 'failed'

export interface BookingSummary {
  booking_reference: string
  appointment_date: string
  appointment_time: string
  total_duration: number
  location_name: string
  status: BookingStatus
  payment_status: PaymentStatus
  payment_method: 'wallet' | 'paystack' | null
  customer_name: string
  user: {
    role: string | null
    gender?: string | null
    first_name: string | null
    last_name: string | null
    avatar_url: string | null
  }
  assigned_staff: { first_name: string | null; last_name: string | null } | null
}

// Brand palette only. Settled states are filled, open ones outlined,
// so the state reads without relying on hue.
const STATUS_TONE: Record<BookingStatus, string> = {
  pending: 'text-white ring-white/60',
  confirmed: 'bg-white text-[#7B2D8E] ring-white',
  completed: 'bg-white text-[#7B2D8E] ring-white',
  cancelled: 'text-white ring-white/60 line-through',
  no_show: 'text-white ring-white/60',
}

const PAYMENT_TONE: Record<PaymentStatus, string> = {
  unpaid: 'bg-white text-[#7B2D8E] ring-[#7B2D8E]/40',
  paid: 'bg-[#7B2D8E] text-white ring-[#7B2D8E]',
  refunded: 'bg-[#F6EEF9] text-[#7B2D8E] ring-[#7B2D8E]/30',
  failed: 'bg-white text-[#5A1D6A] ring-[#5A1D6A]/40',
}

const PILL =
  'inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] ring-1 ring-inset'
const LABEL = 'text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-500'

/**
 * Top card of the admin booking page: when and where on solid purple,
 * then money, then people. Flat colour only: no gradients or shadows.
 */
export function BookingSummaryCard({
  booking,
  longDate,
  total,
  showUnassigned,
}: {
  booking: BookingSummary
  longDate: string
  total: string
  /** Finished bookings don't need a "nobody assigned" prompt. */
  showUnassigned: boolean
}) {
  const day = new Date(`${booking.appointment_date}T00:00:00`)
  const validDay = !Number.isNaN(day.getTime())
  const staff = booking.assigned_staff
  const staffName = [staff?.first_name, staff?.last_name].filter(Boolean).join(' ')
  const showTherapist = Boolean(staff) || showUnassigned

  return (
    <section className="overflow-hidden rounded-2xl border border-[#7B2D8E]/15 bg-white md:flex md:min-h-[184px]">
      <div className="relative overflow-hidden bg-[#7B2D8E] px-5 py-5 text-white sm:px-6 sm:py-6 md:flex md:flex-[3] md:items-center">
        <LogoButterfly className="pointer-events-none absolute -bottom-3 right-4 w-24 text-white/10 sm:right-6 sm:w-28" />
        <div className="relative flex w-full items-start gap-4">
          <div
            className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-2xl bg-white text-[#7B2D8E] sm:h-14 sm:w-14"
            aria-hidden="true"
          >
            <span className="text-[10px] font-semibold uppercase leading-none tracking-[0.1em]">
              {validDay ? day.toLocaleDateString('en-GB', { month: 'short' }).slice(0, 3) : '--'}
            </span>
            <span className="mt-1 text-xl font-semibold leading-none tabular-nums">
              {validDay ? day.getDate() : '--'}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={cn(PILL, STATUS_TONE[booking.status])}>
                {booking.status.replace('_', ' ')}
              </span>
              <span className="font-mono text-[11.5px] font-semibold text-white/85">
                {booking.booking_reference}
              </span>
            </div>
            <h1 className="mt-2 text-balance text-lg font-semibold leading-tight tracking-tight sm:text-xl">
              {longDate}
            </h1>
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm text-white/85">
              <span className="inline-flex items-center gap-1.5">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="font-semibold text-white">{booking.appointment_time}</span>
                <span aria-hidden>·</span>
                <span className="whitespace-nowrap">{booking.total_duration} min</span>
              </span>
              <span className="inline-flex min-w-0 items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
                <span className="min-w-0 break-words">{booking.location_name}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="md:flex md:flex-[2] md:flex-col md:justify-center">
        <div className="flex items-end justify-between gap-4 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className={LABEL}>Total charged</p>
            <p className="mt-1 text-2xl font-semibold leading-tight tabular-nums text-[#7B2D8E] sm:text-[26px]">
              {total}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <span className={cn(PILL, PAYMENT_TONE[booking.payment_status])}>
              {booking.payment_status}
            </span>
            {booking.payment_method && (
              <p className="text-[11.5px] text-gray-500">
                via <span className="capitalize">{booking.payment_method}</span>
              </p>
            )}
          </div>
        </div>

        <dl
          className={cn(
            'mx-5 grid gap-3 border-t border-[#7B2D8E]/15 py-4 sm:mx-6',
            showTherapist && 'grid-cols-[5fr_4fr]',
          )}
        >
          <div className="flex min-w-0 items-center gap-2">
            <span className="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-full bg-[#7B2D8E] text-[11px] font-semibold text-white">
              <UserAvatar
                avatarUrl={booking.user.avatar_url}
                role={booking.user.role}
                gender={booking.user.gender}
                firstName={booking.user.first_name}
                lastName={booking.user.last_name}
                sizePx={64}
                fallback={(booking.customer_name || 'U').charAt(0).toUpperCase()}
                imgClassName="h-full w-full object-cover"
              />
            </span>
            <div className="min-w-0">
              <dt className={LABEL}>Customer</dt>
              <dd className="mt-0.5 break-words text-[13px] font-medium leading-snug text-gray-900">
                {booking.customer_name}
              </dd>
            </div>
          </div>
          {showTherapist && (
            <div className="flex min-w-0 items-center gap-2">
              <span
                className={cn(
                  'grid h-8 w-8 shrink-0 place-items-center rounded-full text-[#7B2D8E]',
                  staff ? 'bg-[#F6EEF9]' : 'border border-dashed border-[#7B2D8E]/50',
                )}
              >
                <UserCog className="h-4 w-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <dt className={LABEL}>Therapist</dt>
                <dd
                  className={cn(
                    'mt-0.5 break-words text-[13px] font-medium leading-snug',
                    staff ? 'text-gray-900' : 'text-[#7B2D8E]',
                  )}
                >
                  {staff ? staffName || 'Assigned' : 'Unassigned'}
                </dd>
              </div>
            </div>
          )}
        </dl>
      </div>
    </section>
  )
}
