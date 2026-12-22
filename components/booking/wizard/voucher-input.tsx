'use client'

// ---------------------------------------------------------------------------
// components/booking/wizard/voucher-input.tsx
//
// "Have a voucher code?" widget rendered inside the booking review step.
//
// Design intent
// -------------
// Once applied, the code is shown as a flat paper voucher — code on
// one half, the discount on the other, a dashed perforation between —
// so it reads as "value" and encourages use of the discount system.
//
// State machine (purely local, validated server-side):
//   idle   → user is typing
//   probing→ POST /api/vouchers/validate in flight
//   ok     → tick + voucher card; we forward {code, voucherId,
//            discountKobo} to the parent via onApplied()
//   bad    → red message, parent's voucher is cleared via onApplied(null)
//
// We never trust the client outcome on submit — the booking initiate API
// re-validates before persisting; this component just gives the customer
// fast feedback so they know whether the code "took".
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState } from 'react'
import {
  Ticket,
  CheckCircle2,
  X,
  Loader2,
  TicketX,
} from 'lucide-react'

interface AppliedVoucher {
  /** Voucher row id (`vouchers.id`) — we never trust this from the client
   *  on submit, but the server uses the code to re-resolve the row. */
  voucherId: string
  /** Display label, e.g. "WELCOME20" — uppercased by the server. */
  code: string
  /** Discount in kobo for the supplied subtotal. */
  discountKobo: number
  /** Optional human label shown next to the chip ("Welcome offer"). */
  label?: string | null
  /** "percent" → "20% off"; "fixed" → "₦5,000 off" (for the chip). */
  type: 'percent' | 'fixed'
  value: number
}

interface Props {
  /** Booking subtotal in kobo BEFORE the voucher. Used for live discount
   *  preview and sent to the validator as `subtotal` (in naira). */
  subtotalKobo: number
  /** Currently applied voucher, if any — kept in the parent so it
   *  survives wizard step changes. */
  applied: AppliedVoucher | null
  /** Called whenever the applied voucher changes. Pass `null` to clear. */
  onApplied: (voucher: AppliedVoucher | null) => void
}

const formatNaira = (kobo: number) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    maximumFractionDigits: 0,
  }).format(kobo / 100)

export function VoucherInput({ subtotalKobo, applied, onApplied }: Props) {
  // Open/closed gate — keep the surface tight for users who don't
  // have a code, but make it absolutely obvious for those who do.
  // We auto-open the panel as soon as a voucher is applied so the
  // customer can see what they redeemed.
  const [open, setOpen] = useState<boolean>(Boolean(applied))
  const [code, setCode] = useState<string>(applied?.code ?? '')
  const [probing, setProbing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // Latest probe id — used to drop responses that arrived after a
  // newer request (so the UI reflects the user's latest input even
  // under network flakiness).
  const probeId = useRef(0)

  useEffect(() => {
    // Sync local input with parent — happens when applied is cleared
    // from outside (e.g. customer navigates back, changes services
    // and the parent decides to re-validate).
    setCode(applied?.code ?? '')
  }, [applied?.code])

  // If subtotal changes while a voucher is applied, re-probe so the
  // discount preview stays accurate (e.g. customer adds another
  // treatment). Keeps client + server in sync without a full reload.
  useEffect(() => {
    if (!applied || !applied.code) return
    const id = ++probeId.current
    void (async () => {
      try {
        const res = await fetch('/api/vouchers/validate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code: applied.code,
            subtotal: subtotalKobo / 100,
          }),
        })
        const json = (await res.json()) as
          | { valid: true; voucher: any; discount: number }
          | { valid: false; reason: string }
        if (id !== probeId.current) return
        if (!json.valid) {
          onApplied(null)
          setError(json.reason)
          return
        }
        onApplied({
          voucherId: json.voucher.id,
          code: json.voucher.code,
          discountKobo: Math.round(json.discount * 100),
          label: json.voucher.label,
          type: json.voucher.type,
          value: Number(json.voucher.value),
        })
      } catch {
        /* network blips don't clear an applied voucher; the server
           will re-validate at /api/bookings/initiate. */
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subtotalKobo])

  const apply = async () => {
    const trimmed = code.trim()
    if (!trimmed) {
      setError('Enter a voucher code')
      return
    }
    setError(null)
    setProbing(true)
    const id = ++probeId.current
    try {
      const res = await fetch('/api/vouchers/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: trimmed,
          // Validator works in naira — convert at the boundary.
          subtotal: subtotalKobo / 100,
        }),
      })
      const json = (await res.json()) as
        | { valid: true; voucher: any; discount: number }
        | { valid: false; reason: string }
      if (id !== probeId.current) return
      if (!json.valid) {
        onApplied(null)
        setError(json.reason || 'Invalid voucher code')
        return
      }
      onApplied({
        voucherId: json.voucher.id,
        code: json.voucher.code,
        discountKobo: Math.round(json.discount * 100),
        label: json.voucher.label,
        type: json.voucher.type,
        value: Number(json.voucher.value),
      })
    } catch {
      setError('Could not check that code. Please try again.')
    } finally {
      setProbing(false)
    }
  }

  const clear = () => {
    setCode('')
    setError(null)
    onApplied(null)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      apply()
    }
  }

  // Collapsed state — a quiet dashed row with a text action.
  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group flex w-full items-center gap-3 rounded-2xl border border-dashed border-[#7B2D8E]/30 bg-white px-4 py-3.5 text-left transition-colors hover:border-[#7B2D8E]/60 hover:bg-[#7B2D8E]/[0.03]"
        aria-expanded="false"
      >
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#7B2D8E]/10 text-[#7B2D8E]">
          <Ticket className="h-4 w-4" strokeWidth={2.25} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-gray-900">
            Have a voucher code?
          </span>
          <span className="block text-[12px] text-gray-500">
            Add it to take money off your booking.
          </span>
        </span>
        <span className="shrink-0 text-[13px] font-semibold text-[#7B2D8E] group-hover:underline">
          Add code
        </span>
      </button>
    )
  }

  // Applied state — a flat paper voucher: code on the left, value on
  // the right, a dashed perforation between them.
  if (applied) {
    const valueLabel =
      applied.type === 'percent'
        ? `${Math.round(Number(applied.value))}% off`
        : `${formatNaira(Number(applied.value) * 100)} off`

    return (
      <div
        className="flex items-stretch overflow-hidden rounded-2xl border-2 border-[#7B2D8E] bg-[#7B2D8E]/[0.04]"
        role="status"
        aria-live="polite"
      >
        <div className="min-w-0 flex-1 px-4 py-3.5 sm:px-5">
          <p className="flex items-center gap-1.5 text-[12px] font-medium text-[#7B2D8E]">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
            Voucher applied
          </p>
          <p className="mt-1 truncate text-base font-semibold tracking-[0.08em] text-gray-900">
            {applied.code}
          </p>
          {applied.label ? (
            <p className="truncate text-[12px] text-gray-500">{applied.label}</p>
          ) : null}
        </div>

        {/* Perforation between the two halves. */}
        <span aria-hidden className="my-3 w-0 border-l-2 border-dashed border-[#7B2D8E]/25" />

        <div className="flex shrink-0 flex-col items-end justify-center px-4 py-3.5 text-right sm:px-5">
          <p className="text-[12px] font-medium text-gray-500">{valueLabel}</p>
          <p className="text-base font-semibold text-[#7B2D8E] tabular-nums">
            − {formatNaira(applied.discountKobo)}
          </p>
          <button
            type="button"
            onClick={clear}
            className="mt-0.5 inline-flex items-center gap-1 text-[12px] font-medium text-gray-500 underline-offset-2 hover:text-gray-800 hover:underline"
          >
            <X className="h-3 w-3" />
            Remove
          </button>
        </div>
      </div>
    )
  }

  // Editing state — input + Apply button.
  return (
    <div className="rounded-2xl border border-[#7B2D8E]/20 bg-white p-4 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
          <Ticket className="h-4 w-4 text-[#7B2D8E]" />
          Voucher code
        </p>
        <button
          type="button"
          onClick={() => {
            setOpen(false)
            clear()
          }}
          className="text-[12px] font-medium text-gray-500 hover:text-gray-800"
        >
          Cancel
        </button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-stretch">
        <div className="relative flex-1">
          <input
            type="text"
            value={code}
            onChange={(e) => {
              setCode(e.target.value.toUpperCase())
              setError(null)
            }}
            onKeyDown={onKeyDown}
            placeholder="WELCOME20"
            spellCheck={false}
            autoCapitalize="characters"
            autoCorrect="off"
            className="block h-12 w-full rounded-xl border border-gray-200 bg-white px-3.5 pr-10 text-[15px] font-semibold tracking-[0.08em] text-gray-900 outline-none placeholder:font-normal placeholder:tracking-normal placeholder:text-gray-300 focus:border-[#7B2D8E] focus:ring-2 focus:ring-[#7B2D8E]/20"
            aria-label="Voucher code"
            aria-invalid={Boolean(error)}
          />
          {code ? (
            <button
              type="button"
              onClick={() => setCode('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              aria-label="Clear code"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
        <button
          type="button"
          onClick={apply}
          disabled={probing || !code.trim()}
          className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl bg-[#7B2D8E] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A] disabled:opacity-50"
        >
          {probing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {probing ? 'Checking…' : 'Apply'}
        </button>
      </div>

      {error ? (
        <div className="mt-2 flex items-center gap-1.5 text-[12px] font-medium text-rose-600">
          <TicketX className="h-3.5 w-3.5" />
          {error}
        </div>
      ) : (
        <p className="mt-2 text-[12px] text-gray-500">
          Codes are case-insensitive. Discount is applied to your total above.
        </p>
      )}
    </div>
  )
}
