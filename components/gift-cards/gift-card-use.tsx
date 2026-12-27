'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, Loader2, MapPin } from 'lucide-react'

export interface GiftCardUseInfo {
  usedAt: string | null
  usedByName?: string | null
  usedLocation?: string | null
}

export function formatGiftCardUseDate(value: string): string {
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  return d.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' })
}

/** "23 Dec 2026, 4:05 pm WAT · Jamie Taylor · Ikoyi" — staff and admin only. */
export function describeGiftCardUse(use: GiftCardUseInfo): string {
  if (!use.usedAt) return ''
  return [`${formatGiftCardUseDate(use.usedAt)} WAT`, use.usedByName || 'Team member', use.usedLocation]
    .filter(Boolean)
    .join(' · ')
}

export class GiftCardUseError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

/** Marks a card as used (admin and staff) or undoes it (admin only). */
export async function sendGiftCardUseAction(
  requestId: number | string,
  action: 'mark_used' | 'undo_used',
  locationId?: string | null,
): Promise<{ request?: Record<string, unknown> }> {
  const response = await fetch('/api/admin/gift-cards', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestId, action, ...(locationId ? { value: locationId } : {}) }),
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new GiftCardUseError(result.error || 'Could not update gift card.', response.status)
  return result
}

interface BranchOption {
  id: string
  name: string
}

/**
 * The confirm step before a card is marked as used. Inline rather than a
 * second dialog, so it works inside the verify dialog and on a phone.
 */
export function GiftCardUseConfirm({
  amountText,
  recipientName,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  amountText: string
  recipientName: string
  busy: boolean
  error?: string | null
  onConfirm: (locationId: string | null) => void
  onCancel: () => void
}) {
  const [branches, setBranches] = useState<BranchOption[]>([])
  const [branch, setBranch] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    fetch('/api/bookings/locations', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { locations: [] }))
      .then((data: { locations?: BranchOption[] }) => {
        if (live) setBranches((data.locations || []).filter((l) => l?.id && l?.name))
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [])

  return (
    <div
      role="group"
      aria-label="Confirm gift card use"
      data-testid="gift-card-use-confirm"
      className="rounded-2xl border border-[#7B2D8E]/30 bg-white p-4 space-y-4"
    >
      <div>
        <p className="text-base font-semibold text-[#1a0d1f]">Mark this gift card as used?</p>
        <p className="mt-1 text-sm text-gray-600">
          {amountText} for {recipientName}. It can&rsquo;t be used again after this.
        </p>
      </div>
      {branches.length > 0 && (
        <fieldset>
          <legend className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-gray-500">
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            Branch (optional)
          </legend>
          <div className="flex flex-wrap gap-2">
            {branches.map((b) => (
              <button
                key={b.id}
                type="button"
                aria-pressed={branch === b.id}
                onClick={() => setBranch(branch === b.id ? null : b.id)}
                className={`h-10 rounded-full border px-4 text-sm font-medium transition-colors cursor-pointer ${
                  branch === b.id
                    ? 'border-[#7B2D8E] bg-[#F3E8F7] text-[#5A1D6A]'
                    : 'border-gray-200 bg-white text-gray-700 hover:border-[#7B2D8E]/40'
                }`}
              >
                {b.name}
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {error && (
        <p role="alert" className="text-sm text-derma-950 font-semibold">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="h-11 shrink-0 px-4 rounded-xl border border-gray-200 bg-white text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onConfirm(branch)}
          disabled={busy}
          className="h-11 flex-1 sm:flex-none sm:px-5 whitespace-nowrap rounded-xl bg-[#7B2D8E] text-sm font-semibold text-white hover:bg-[#5A1D6A] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
          {busy ? 'Saving…' : 'Yes, mark as used'}
        </button>
      </div>
    </div>
  )
}
