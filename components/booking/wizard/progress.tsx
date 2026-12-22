'use client'

import { Check } from 'lucide-react'

// Segmented step progress shared by the booking wizard and the
// consultation flow. Every step is a thin bar that fills with brand
// purple once reached, so progress reads at a glance on any width.
// Labels sit under each bar from `sm` up; on phones the step title in
// the card header names the current step, so we only print
// "Step 2 of 4" to keep the row short and free of truncated labels.
export interface WizardProgressProps {
  steps: { key: string; label: string }[]
  current: number // 0-indexed
  ariaLabel?: string
}

export function WizardProgress({
  steps,
  current,
  ariaLabel = 'Booking progress',
}: WizardProgressProps) {
  return (
    <nav aria-label={ariaLabel} className="w-full">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7B2D8E] sm:hidden">
        Step {current + 1} of {steps.length}
      </p>
      <ol className="mt-2.5 flex gap-1.5 sm:mt-0 sm:gap-3">
        {steps.map((step, i) => {
          const isDone = i < current
          const isCurrent = i === current
          return (
            <li
              key={step.key}
              aria-current={isCurrent ? 'step' : undefined}
              className="min-w-0 flex-1"
            >
              <span
                aria-hidden="true"
                className={[
                  'block h-1 rounded-full transition-colors',
                  isDone || isCurrent ? 'bg-[#7B2D8E]' : 'bg-gray-200',
                ].join(' ')}
              />
              <span
                className={[
                  'mt-2.5 hidden items-center gap-1.5 truncate text-xs sm:flex',
                  isCurrent
                    ? 'font-semibold text-gray-900'
                    : isDone
                      ? 'font-medium text-[#7B2D8E]'
                      : 'font-medium text-gray-400',
                ].join(' ')}
              >
                {isDone ? (
                  <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
                ) : (
                  <span className="tabular-nums">{i + 1}.</span>
                )}
                <span className="truncate">{step.label}</span>
              </span>
              <span className="sr-only sm:hidden">
                {step.label}
                {isDone ? ' (done)' : isCurrent ? ' (current)' : ''}
              </span>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
