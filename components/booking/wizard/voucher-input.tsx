'use client'

// ---------------------------------------------------------------------------
// components/booking/wizard/voucher-input.tsx
//
// "Have a voucher code?" widget rendered inside the booking review step.
//
// One row of the ticket's money part, above the total: a quiet link until
// it's needed, a single code field when open, and the discount once applied.
//
// State machine (purely local, validated server-side):
//   idle   → user is typing
//   probing→ POST /api/vouchers/validate in flight
//   ok     → discount row; we forward {code, voucherId,
//            discountKobo} to the parent via onApplied()
//   bad    → red message, parent's voucher is cleared via onApplied(null)
//
// We never trust the client outcome on submit — the booking initiate API
// re-validates before persisting; this component just gives the customer
// fast feedback so they know whether the code "took".
// ---------------------------------------------------------------------------

import { useEffect, useRef, useState } from 'react'
import type { ValidateResult } from '@/lib/vouchers'
import {
  Ticket,
  Loader2,
  X,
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
        const json: ValidateResult = await res.json()
        if (id !== probeId.current) return
        if (json.valid === false) {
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
      const json: ValidateResult = await res.json()
      if (id !== probeId.current) return
      if (json.valid === false) {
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
      if (id === probeId.current) setError('Could not check that code. Please try again.')
    } finally {
      if (id === probeId.current) setProbing(false)
    }
  }

  const clear = () => {
    // Drop any check still in flight, so it can't apply after a cancel.
    probeId.current++
    setProbing(false)
    setCode('')
    setError(null)
    setOpen(false)
    onApplied(null)
  }

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      apply()
    }
  }

  if (applied) {
    const valueLabel =
      applied.type === 'percent'
        ? `${Math.round(Number(applied.value))}% off`
        : `${formatNaira(Number(applied.value) * 100)} off`

    return (
      <div className="flex items-center justify-between gap-3 text-sm" role="status">
        <span className="flex min-w-0 items-center gap-2 text-[#7B2D8E]">
          <Ticket className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block break-all font-semibold leading-snug">{applied.code}</span>
            <span className="block text-[12px] leading-snug text-gray-600">
              {applied.label ? `${applied.label}, ` : ''}
              {valueLabel}
            </span>
          </span>
          <button
            type="button"
            onClick={clear}
            aria-label={`Remove voucher ${applied.code}`}
            className="-my-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-[#7B2D8E]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </span>
        <span className="shrink-0 font-semibold tabular-nums text-[#7B2D8E]">
          − {formatNaira(applied.discountKobo)}
        </span>
      </div>
    )
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="-my-2 flex min-h-11 w-full items-center gap-2 rounded-lg text-left text-[13px] font-semibold text-[#7B2D8E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]"
      >
        <Ticket className="h-4 w-4" aria-hidden="true" />
        Add a voucher code
      </button>
    )
  }

  return (
    <div>
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase())
            setError(null)
          }}
          onKeyDown={onKeyDown}
          // Opened by a tap, so the keyboard should follow.
          autoFocus
          placeholder="Voucher code"
          spellCheck={false}
          autoCapitalize="characters"
          autoCorrect="off"
          className="h-11 min-w-0 flex-1 rounded-xl border border-[#C79BDB] bg-white px-3 text-base font-semibold text-gray-900 outline-none placeholder:font-normal placeholder:text-gray-500 focus:border-[#7B2D8E] focus:ring-2 focus:ring-[#7B2D8E]/20 sm:text-sm"
          aria-label="Voucher code"
          aria-invalid={Boolean(error)}
          aria-describedby={error ? 'voucher-error' : undefined}
        />
        <button
          type="button"
          onClick={apply}
          disabled={probing || !code.trim()}
          className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#7B2D8E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 disabled:opacity-50"
        >
          {probing ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          {probing ? 'Checking…' : 'Apply'}
        </button>
        <button
          type="button"
          onClick={clear}
          aria-label="Cancel voucher"
          className="-mx-1.5 flex h-11 w-9 shrink-0 items-center justify-center rounded-full text-gray-600 hover:bg-[#7B2D8E]/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {error ? (
        <p id="voucher-error" role="alert" className="mt-1.5 text-[12px] font-semibold text-derma-950">
          {error}
        </p>
      ) : null}
    </div>
  )
}
