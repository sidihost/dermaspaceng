'use client'

import { useEffect } from 'react'
import useSWR from 'swr'
import { Check, Info } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { AppointmentTicket } from '@/components/booking/appointment-ticket'
import { ReviewDetails } from './review-details'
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
  const walletLoading = isAuthenticated && !walletData
  const walletInsufficient = walletBalance < totalNaira

  // Defensive: if a guest somehow ends up with `paymentMethod === 'wallet'`
  // (e.g. they were signed in earlier in the session, picked wallet,
  // then got logged out by token expiry), snap them back to Paystack.
  useEffect(() => {
    if (!authLoading && !isAuthenticated && paymentMethod === 'wallet') {
      onPaymentMethodChange('paystack')
    }
  }, [authLoading, isAuthenticated, paymentMethod, onPaymentMethodChange])

  return (
    <div className="space-y-3">
      <section aria-labelledby="appointment-title">
        <h2 id="appointment-title" className="sr-only">
          Your appointment
        </h2>
        <AppointmentTicket
          dateISO={date}
          time={time}
          minutes={totalDuration}
          branch={location.name}
          address={location.address}
          lines={services.map((s) => ({
            key: `${s.categoryId}::${s.treatmentId}::${s.variantId ?? ''}`,
            name: s.treatmentName,
            option: s.variantLabel,
            detail: `${s.categoryName}, ${s.duration} min`,
            price: formatNaira(s.priceKobo),
          }))}
          total={
            <div className="space-y-1.5">
              {discountKobo > 0 ? (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Subtotal</span>
                  <span className="font-medium tabular-nums text-gray-700">
                    {formatNaira(subtotalKobo)}
                  </span>
                </div>
              ) : null}
              <VoucherInput
                subtotalKobo={subtotalKobo}
                applied={voucher}
                onApplied={onVoucherChange}
              />
              <div
                className="flex items-center justify-between border-t border-[#E4D3EC] pt-2.5"
                aria-live="polite"
              >
                <span className="text-sm font-semibold text-[#4A1458]">
                  {discountKobo > 0 ? 'Total due' : 'Total'}
                </span>
                <span className="text-xl font-bold leading-none tabular-nums text-[#4A1458]">
                  {formatNaira(totalKobo)}
                </span>
              </div>
            </div>
          }
        />
      </section>

      <ReviewDetails
        name={customerName}
        email={customerEmail}
        phone={customerPhone}
        notes={notes}
        recurrence={recurrence}
        recurrenceCustom={recurrenceCustom}
        onCustomerChange={onCustomerChange}
        onRecurrenceChange={onRecurrenceChange}
        onRecurrenceCustomChange={onRecurrenceCustomChange}
      />

      {/* Guests have no wallet, so they get one full-width choice. */}
      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold text-gray-900">Pay with</legend>
        <div className={isAuthenticated ? 'grid grid-cols-2 gap-2' : 'grid'}>
          {isAuthenticated ? (
            <PaymentOption
              label="Wallet"
              detail={
                walletLoading ? 'Checking balance…' : `Balance: ${formatNaira(walletBalance * 100)}`
              }
              warning={
                !walletLoading && walletInsufficient ? 'Insufficient, top up or use card' : undefined
              }
              checked={paymentMethod === 'wallet'}
              disabled={walletLoading || walletInsufficient}
              onSelect={() => onPaymentMethodChange('wallet')}
            />
          ) : null}
          <PaymentOption
            label="Card / Bank"
            detail="via Paystack"
            checked={paymentMethod === 'paystack'}
            onSelect={() => onPaymentMethodChange('paystack')}
          />
        </div>
      </fieldset>

      <p className="flex items-start gap-1.5 text-[12px] leading-snug text-gray-600">
        <Info className="mt-px h-3.5 w-3.5 shrink-0 text-[#7B2D8E]" aria-hidden="true" />
        <span>
          Cancel or reschedule at least 12 hours before your visit. For later changes, call us.
        </span>
      </p>
    </div>
  )
}

function PaymentOption({
  label,
  detail,
  warning,
  checked,
  disabled = false,
  onSelect,
}: {
  label: string
  detail: string
  warning?: string
  checked: boolean
  disabled?: boolean
  onSelect: () => void
}) {
  return (
    <label
      className={[
        'relative block min-h-[52px] rounded-xl border px-3 py-2 transition-colors',
        'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#7B2D8E] has-[:focus-visible]:ring-offset-2',
        checked
          ? 'border-[#7B2D8E] bg-[#7B2D8E]/5'
          : 'border-gray-200 bg-white hover:border-[#7B2D8E]/40',
        disabled ? 'cursor-not-allowed bg-gray-50' : 'cursor-pointer',
      ].join(' ')}
    >
      <input
        type="radio"
        name="booking-payment-method"
        className="sr-only"
        checked={checked}
        disabled={disabled}
        onChange={onSelect}
      />
      <span className="flex items-center justify-between gap-2">
        <span className="text-sm font-semibold leading-snug text-gray-900">{label}</span>
        <span
          className={[
            'flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full border',
            checked ? 'border-[#7B2D8E] bg-[#7B2D8E] text-white' : 'border-gray-400 bg-white',
          ].join(' ')}
          aria-hidden="true"
        >
          {checked ? <Check className="h-3 w-3" strokeWidth={3} /> : null}
        </span>
      </span>
      <span className="block text-[12px] leading-snug tracking-tight text-gray-600">{detail}</span>
      {warning ? (
        <span className="block text-[12px] font-semibold leading-snug text-derma-950">{warning}</span>
      ) : null}
    </label>
  )
}
