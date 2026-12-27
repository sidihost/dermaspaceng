'use client'

import { Check } from 'lucide-react'

// Slim 4-dot progress indicator. We deliberately use dots rather
// than the labelled stepper from shadcn — labels eat horizontal
// space on mobile and the customer doesn't really need to read
// "Date & Time" again right after they leave it.
//
// Mobile compaction (Google / Vercel pattern)
// -------------------------------------------
// Up to and including ~640px we ONLY show the label for the CURRENT
// step. Other steps render as bare numbered/checked dots. That
// matches how Google Pay, Vercel deploy wizards and Stripe Checkout
// handle multi-step nav on phones — it eliminates the ugly
// "Loca…/Servi…/Date…/Revie…" truncation we were shipping before
// (see screenshot dated 2026-05-04) and lets the user actually read
// the step they're on.
export interface WizardProgressProps {
  steps: readonly { key: string; label: string }[]
  current: number // 0-indexed
}

export function WizardProgress({ steps, current }: WizardProgressProps) {
  return (
    <nav aria-label="Booking progress" className="w-full">
      <ol className="flex items-center gap-1.5">
        {steps.map((step, i) => {
          const isDone = i < current
          const isCurrent = i === current
          return (
            <li
              key={step.key}
              className={[
                'flex min-w-0 items-center gap-1.5',
                // The current step gets more room so its label is
                // shown in full on phones instead of "Locati…".
                isCurrent ? 'flex-[2] sm:flex-1' : 'flex-1',
              ].join(' ')}
            >
              <span
                aria-current={isCurrent ? 'step' : undefined}
                className={[
                  'flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-colors',
                  isDone
                    ? 'bg-[#7B2D8E] text-white'
                    : isCurrent
                      ? 'bg-[#7B2D8E] text-white ring-4 ring-[#7B2D8E]/15'
                      : 'bg-white text-gray-400 ring-1 ring-inset ring-gray-200',
                ].join(' ')}
              >
                {isDone ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i + 1}
              </span>
              {/* Mobile: only the current step's label is visible —
                  prevents the four-way "Loca…/Servi…/Date…/Revie…"
                  truncation. Desktop (sm+): every label is shown so
                  the user can scan ahead. */}
              <span
                className={[
                  'truncate text-[11px]',
                  isCurrent
                    ? 'font-semibold text-[#7B2D8E]'
                    : isDone
                      ? 'hidden font-medium text-gray-700 sm:inline'
                      : 'hidden font-medium text-gray-400 sm:inline',
                ].join(' ')}
              >
                {step.label}
              </span>
              {i < steps.length - 1 ? (
                <span
                  className={[
                    'ml-1 h-0.5 min-w-2 flex-1 rounded-full',
                    isDone ? 'bg-[#7B2D8E]' : 'bg-gray-200',
                  ].join(' ')}
                  aria-hidden="true"
                />
              ) : null}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
