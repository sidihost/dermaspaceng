'use client'

import { Clock, Phone } from 'lucide-react'
import { BranchCard, branchPhoto } from './branch-card'
import type { WizardLocation } from './types'

interface LocationStepProps {
  locations: WizardLocation[]
  loading: boolean
  selectedId: string | null
  /** The customer's saved preferred branch, if any. Only used to
   *  label that card; it never changes the selection. */
  preferredId?: string | null
  onSelect: (id: string) => void
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function summariseDays(days: number[]): string {
  if (days.length === 0) return 'Closed'
  if (days.length === 7) return 'Open daily'
  // Compress contiguous ranges (Mon–Sat) where possible. Tiny helper
  // — we expect 5–6 day weeks so this is fine.
  const sorted = [...days].sort()
  const ranges: string[] = []
  let start = sorted[0]
  let prev = sorted[0]
  for (let i = 1; i < sorted.length; i++) {
    const d = sorted[i]
    if (d === prev + 1) {
      prev = d
      continue
    }
    ranges.push(start === prev ? DAY_LABELS[start] : `${DAY_LABELS[start]}–${DAY_LABELS[prev]}`)
    start = d
    prev = d
  }
  ranges.push(start === prev ? DAY_LABELS[start] : `${DAY_LABELS[start]}–${DAY_LABELS[prev]}`)
  return ranges.join(', ')
}

export function LocationStep({
  locations,
  loading,
  selectedId,
  preferredId,
  onSelect,
}: LocationStepProps) {
  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-2xl bg-gray-100 sm:h-64"
          />
        ))}
      </div>
    )
  }

  if (locations.length === 0) {
    return (
      <p className="rounded-2xl border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600">
        No locations are accepting online bookings right now. Please call
        the front desk to book.
      </p>
    )
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 sm:gap-4">
      {locations.map((loc) => (
        <BranchCard
          key={loc.id}
          name={loc.name}
          address={loc.address}
          image={branchPhoto(loc.id, loc.image_url)}
          selected={selectedId === loc.id}
          onSelect={() => onSelect(loc.id)}
        >
          <ul className="space-y-1.5 text-[12px] text-gray-600">
            <li className="flex items-start gap-1.5">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7B2D8E]" aria-hidden="true" />
              {/* Hours vary per weekday; the per-day window in
                  lib/booking.ts governs actual slot availability. */}
              <span>
                <span className="font-medium text-gray-800">
                  {summariseDays(loc.open_days)}
                </span>
                <span className="hidden sm:inline">
                  {' · '}
                  {loc.open_days.includes(0)
                    ? 'Sun–Mon 1pm–7pm, Tue–Thu 10am–7pm, Fri–Sat 10am–10pm'
                    : 'Tue–Thu 10am–7pm, Fri–Sat 10am–10pm'}
                </span>
              </span>
            </li>
            <li className="flex items-center gap-3">
              <a
                href={`tel:${loc.phone}`}
                className="pointer-events-auto relative inline-flex items-center gap-1.5 font-medium text-[#7B2D8E] hover:underline"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                {loc.phone}
              </a>
              {preferredId === loc.id ? (
                <span className="text-gray-500">Your preferred branch</span>
              ) : null}
            </li>
          </ul>
        </BranchCard>
      ))}
    </div>
  )
}
