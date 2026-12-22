'use client'

import { useEffect } from 'react'
import useSWR from 'swr'
import {
  MapPin,
  Calendar,
  Clock,
  Wallet,
  CreditCard,
  Info,
  Repeat,
} from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { VoucherInput } from './voucher-input'
import type { WizardLocation, WizardServiceChoice } from './types'

export interface AppliedVoucherState {
  voucherId: string
  code: string
  discountKobo: number
  label?: string | null
  type: 'percent' | 'fixed'
  value: number
}

/**
 * Recurrence options offered by the booking flow.
 *
 * The customer can mark an appointment as repeating — Weekly,
 * Bi-weekly, Monthly, or a Custom cadence. We don't auto-create the
 * future bookings server-side; the option is captured as metadata on
 * the booking (prepended to `notes`) so the salon team can schedule
 * the recurring series manually with the customer. This keeps the
 * UI promise of "recurring is supported" without committing to an
 * auto-rebill engine that would need card-on-file + scheduling.
 */
export type BookingRecurrence =
  | 'none'
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'custom'

interface ReviewStepProps {
  location: WizardLocation
  services: WizardServiceChoice[]
  date: string
  time: string
  customerName: string
  customerEmail: string
  customerPhone: string
  notes: string
  paymentMethod: 'wallet' | 'paystack'
  voucher: AppliedVoucherState | null
  recurrence: BookingRecurrence
  recurrenceCustom: string
  onCustomerChange: (field: 'name' | 'email' | 'phone' | 'notes', value: string) => void
  onPaymentMethodChange: (m: 'wallet' | 'paystack') => void
  onVoucherChange: (voucher: AppliedVoucherState | null) => void
  onRecurrenceChange: (r: BookingRecurrence) => void
  onRecurrenceCustomChange: (value: string) => void
}

const fetcher = (url: string) => fetch(url).then((r) => r.json())

const formatNaira = (kobo: number) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(kobo / 100)

export function ReviewStep({
  location,
  services,
  date,
  time,
  customerName,
  customerEmail,
  customerPhone,
  notes,
  paymentMethod,
  voucher,
  recurrence,
  recurrenceCustom,
  onCustomerChange,
  onPaymentMethodChange,
  onVoucherChange,
  onRecurrenceChange,
  onRecurrenceCustomChange,
}: ReviewStepProps) {
  const totalDuration = services.reduce((s, x) => s + x.duration, 0)
  const subtotalKobo = services.reduce((s, x) => s + x.priceKobo, 0)
  // Clamp the discount to subtotal so a 100% voucher zeroes the
  // booking but never produces a negative total.
  const discountKobo = voucher
    ? Math.min(Math.max(voucher.discountKobo, 0), subtotalKobo)
    : 0
  const totalKobo = subtotalKobo - discountKobo
  const totalNaira = totalKobo / 100

  // Wallet only exists for signed-in users — guests checking out as
  // visitors don't have one, so we skip the fetch entirely (avoids a
  // 401 round-trip + a misleading "Balance: ₦0 — insufficient" card)
  // and force the payment method to Paystack so the only option they
  // see is Card / Bank. As soon as the user signs in, `isAuthenticated`
  // flips, the wallet fetches, and the wallet card appears.
  const { isAuthenticated, isLoading: authLoading } = useAuth()
  const { data: walletData } = useSWR<{
    success?: boolean
    wallet?: { balance?: number | string }
    error?: string
  }>(
    isAuthenticated ? '/api/wallet' : null,
    fetcher,
    { revalidateOnFocus: false },
  )
  const walletBalance = Number(walletData?.wallet?.balance ?? 0)
  const walletInsufficient = walletBalance < totalNaira

  // Defensive: if a guest somehow ends up with `paymentMethod === 'wallet'`
  // (e.g. they were signed in earlier in the session, picked wallet,
  // then got logged out by token expiry), snap them back to Paystack.
  useEffect(() => {
    if (!authLoading && !isAuthenticated && paymentMethod === 'wallet') {
      onPaymentMethodChange('paystack')
    }
  }, [authLoading, isAuthenticated, paymentMethod, onPaymentMethodChange])

  const dateLabel = new Date(`${date}T00:00:00.000Z`).toLocaleDateString('en-NG', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })

  const inputClass =
    'h-12 w-full rounded-xl border border-gray-200 bg-white px-3.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-[#7B2D8E] focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20'

  return (
    <div className="space-y-4">
      {/* Booking summary — receipt-style: where/when up top, line
          items, then the total in large type. */}
      <section className="overflow-hidden rounded-2xl border border-gray-100 bg-white">
        <div className="grid gap-4 p-4 sm:grid-cols-3 sm:p-5">
          <SummaryItem icon={<MapPin className="h-4 w-4" />} label="Branch">
            <p className="font-semibold text-gray-900">{location.name}</p>
            <p className="text-[12px] text-gray-500">{location.address}</p>
          </SummaryItem>
          <SummaryItem icon={<Calendar className="h-4 w-4" />} label="Date">
            <p className="font-semibold text-gray-900">{dateLabel}</p>
            <p className="text-[12px] text-gray-500">at {time}</p>
          </SummaryItem>
          <SummaryItem icon={<Clock className="h-4 w-4" />} label="Duration">
            <p className="font-semibold text-gray-900">{totalDuration} min</p>
          </SummaryItem>
        </div>

        <ul className="divide-y divide-gray-100 border-t border-gray-100">
          {services.map((s) => (
            <li
              key={`${s.categoryId}::${s.treatmentId}::${s.variantId ?? ''}`}
              className="flex items-start justify-between gap-3 px-4 py-3.5 sm:px-5"
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold text-gray-900">{s.treatmentName}</p>
                {/* Surface the exact option (1hr / 90min / couple …)
                    so the customer confirms — and the frontdesk later
                    sees — precisely which session was booked. */}
                {s.variantLabel ? (
                  <p className="mt-0.5 text-[12px] font-medium text-[#7B2D8E]">
                    {s.variantLabel}
                  </p>
                ) : null}
                <p className="mt-0.5 text-[12px] text-gray-500">
                  {s.categoryName} · {s.duration} min
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold text-gray-900 tabular-nums">
                {formatNaira(s.priceKobo)}
              </span>
            </li>
          ))}
        </ul>

        {/* Subtotal / discount / total. With a voucher the customer sees
            exactly what the code did; without one it collapses to the
            total alone. */}
        <div className="space-y-2 border-t border-gray-100 bg-[#FBF9FC] px-4 py-4 sm:px-5">
          {discountKobo > 0 ? (
            <>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-500">Subtotal</span>
                <span className="font-medium text-gray-700 tabular-nums">
                  {formatNaira(subtotalKobo)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-[#7B2D8E]">
                  Voucher{voucher?.code ? ` · ${voucher.code}` : ''}
                </span>
                <span className="font-semibold text-[#7B2D8E] tabular-nums">
                  − {formatNaira(discountKobo)}
                </span>
              </div>
            </>
          ) : null}
          <div className="flex items-baseline justify-between">
            <span className="text-sm font-semibold text-gray-900">
              {discountKobo > 0 ? 'Total due' : 'Total'}
            </span>
            <span className="text-2xl font-semibold tracking-tight text-gray-900 tabular-nums">
              {formatNaira(totalKobo)}
            </span>
          </div>
        </div>
      </section>

      {/* Voucher input lives right under the totals so the customer
          sees the discount land in the same frame. */}
      <VoucherInput
        subtotalKobo={subtotalKobo}
        applied={voucher}
        onApplied={onVoucherChange}
      />

      {/* Customer details */}
      <section className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5">
        <h3 className="text-[15px] font-semibold text-gray-900">
          Who is the appointment for?
        </h3>
        <div className="mt-4 space-y-3">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-gray-700">Full name</span>
            <input
              type="text"
              value={customerName}
              onChange={(e) => onCustomerChange('name', e.target.value)}
              placeholder="Full name"
              className={inputClass}
              autoComplete="name"
              required
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-gray-700">Email</span>
              <input
                type="email"
                value={customerEmail}
                onChange={(e) => onCustomerChange('email', e.target.value)}
                placeholder="Email"
                className={inputClass}
                autoComplete="email"
                required
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-medium text-gray-700">Phone</span>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => onCustomerChange('phone', e.target.value)}
                placeholder="Phone"
                className={inputClass}
                autoComplete="tel"
                required
              />
            </label>
          </div>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-gray-700">
              Notes <span className="font-normal text-gray-400">(optional)</span>
            </span>
            <textarea
              value={notes}
              onChange={(e) => onCustomerChange('notes', e.target.value)}
              placeholder="Anything we should know? (allergies, preferences…)"
              rows={2}
              className="w-full resize-none rounded-xl border border-gray-200 bg-white px-3.5 py-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-[#7B2D8E] focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20"
            />
          </label>
        </div>
      </section>

      {/* Recurring cadence. Captured as metadata (prepended to the
          notes on submit) so the salon team can schedule the rest of
          the series; the customer only pays for this visit. */}
      <section className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7B2D8E]/10 text-[#7B2D8E]">
            <Repeat className="h-4 w-4" />
          </span>
          <div>
            <h3 className="text-[15px] font-semibold text-gray-900">
              Make this recurring
            </h3>
            <p className="mt-0.5 text-[12px] text-gray-500">
              Pick a cadence — we&apos;ll lock the rest of the series in
              at the salon.
            </p>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {(
            [
              { key: 'none', label: 'One-off' },
              { key: 'weekly', label: 'Weekly' },
              { key: 'biweekly', label: 'Bi-weekly' },
              { key: 'monthly', label: 'Monthly' },
              { key: 'custom', label: 'Custom' },
            ] as Array<{ key: BookingRecurrence; label: string }>
          ).map((opt) => {
            const active = recurrence === opt.key
            return (
              <button
                key={opt.key}
                type="button"
                onClick={() => onRecurrenceChange(opt.key)}
                aria-pressed={active}
                className={[
                  'h-10 whitespace-nowrap rounded-xl border px-2 text-[13px] font-medium transition-colors',
                  active
                    ? 'border-[#7B2D8E] bg-[#7B2D8E] text-white'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E]',
                ].join(' ')}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
        {recurrence === 'custom' && (
          <input
            type="text"
            value={recurrenceCustom}
            onChange={(e) => onRecurrenceCustomChange(e.target.value)}
            placeholder="e.g. Every 3 weeks on Thursday afternoons"
            maxLength={120}
            className={`mt-3 ${inputClass}`}
          />
        )}
        {recurrence !== 'none' && (
          <p className="mt-3 text-[12px] leading-relaxed text-gray-500">
            You&apos;ll only be charged for this visit. The team will
            confirm the rest of the schedule with you.
          </p>
        )}
      </section>

      {/* Payment method. Guests only get Card / Bank (no wallet), so
          the grid collapses to one full-width option for them. */}
      <section className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5">
        <h3 className="text-[15px] font-semibold text-gray-900">Pay with</h3>
        <div
          role="radiogroup"
          aria-label="Payment method"
          className={
            isAuthenticated
              ? 'mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2'
              : 'mt-4 grid grid-cols-1 gap-3'
          }
        >
          {isAuthenticated ? (
            <PaymentOption
              selected={paymentMethod === 'wallet'}
              onSelect={() => onPaymentMethodChange('wallet')}
              disabled={walletInsufficient}
              icon={<Wallet className="h-4 w-4" />}
              title="Wallet"
              hint={`Balance: ${formatNaira(walletBalance * 100)}`}
              warning={
                walletInsufficient ? 'Insufficient — top up or use card' : undefined
              }
            />
          ) : null}
          <PaymentOption
            selected={paymentMethod === 'paystack'}
            onSelect={() => onPaymentMethodChange('paystack')}
            icon={<CreditCard className="h-4 w-4" />}
            title="Card / Bank"
            hint="via Paystack"
          />
        </div>
      </section>

      {/* Cancellation policy */}
      <div className="flex items-start gap-2.5 rounded-2xl bg-[#7B2D8E]/[0.06] p-4 text-[12.5px] leading-relaxed text-[#5A1D6A]">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#7B2D8E]" />
        <p>
          Free cancellation up to 12 hours before your appointment — refunds go
          back to your wallet automatically. Late changes? Just call us.
        </p>
      </div>
    </div>
  )
}

function SummaryItem({
  icon,
  label,
  children,
}: {
  icon: React.ReactNode
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-start gap-3 text-sm">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7B2D8E]/10 text-[#7B2D8E]">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-medium text-gray-500">{label}</p>
        {children}
      </div>
    </div>
  )
}

function PaymentOption({
  selected,
  onSelect,
  disabled,
  icon,
  title,
  hint,
  warning,
}: {
  selected: boolean
  onSelect: () => void
  disabled?: boolean
  icon: React.ReactNode
  title: string
  hint: string
  warning?: string
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      disabled={disabled}
      className={[
        'flex items-center gap-3 rounded-xl border-2 p-3.5 text-left transition-colors',
        selected
          ? 'border-[#7B2D8E] bg-[#7B2D8E]/[0.04]'
          : 'border-gray-100 bg-white hover:border-[#7B2D8E]/30',
        disabled ? 'opacity-60' : '',
      ].join(' ')}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#7B2D8E]/10 text-[#7B2D8E]">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-gray-900">{title}</span>
        <span className="block text-[12px] text-gray-500">{hint}</span>
        {warning ? (
          <span className="mt-1 block text-[12px] font-medium text-red-600">{warning}</span>
        ) : null}
      </span>
      <span
        aria-hidden="true"
        className={[
          'flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2',
          selected ? 'border-[#7B2D8E]' : 'border-gray-300',
        ].join(' ')}
      >
        {selected ? <span className="h-2.5 w-2.5 rounded-full bg-[#7B2D8E]" /> : null}
      </span>
    </button>
  )
}
