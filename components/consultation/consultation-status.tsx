import { cn } from '@/lib/utils'

/**
 * Consultation status, shown as plain text with a small dot (no pills).
 *
 * Shared by the member's consultation details and responses pages so
 * both describe "where it stands" in the same words. Display only: the
 * status itself is set by staff and read from the API unchanged.
 *
 * Strict Dermaspace visual language:
 *   • Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac (#FAF6FB),
 *     flat white surfaces, and 1px hairline borders.
 *   • ZERO gradients, ZERO shadows, ZERO Sparkles or Zap icons.
 *   • Hierarchy through purple intensity, never a new hue.
 */

export interface ConsultationStatusMeta {
  label: string
  line: string
  dot: string
}

export const CONSULTATION_STATUS: Record<string, ConsultationStatusMeta> = {
  pending: {
    label: 'Pending review',
    line: 'Our team is reading your request and will reply here.',
    dot: 'border border-[#7B2D8E] bg-white',
  },
  confirmed: {
    label: 'Confirmed',
    line: 'Your consultation is booked. We look forward to seeing you.',
    dot: 'bg-[#7B2D8E]',
  },
  completed: {
    label: 'Completed',
    line: 'Thank you for visiting Dermaspace.',
    dot: 'bg-[#5A1D6A]',
  },
  cancelled: {
    label: 'Cancelled',
    line: 'This consultation was cancelled.',
    dot: 'bg-gray-300',
  },
}

export function consultationStatus(status: string): ConsultationStatusMeta {
  return CONSULTATION_STATUS[status] ?? CONSULTATION_STATUS.pending
}

export function ConsultationStatusText({
  status,
  className,
  withLine = false,
}: {
  status: string
  className?: string
  withLine?: boolean
}) {
  const meta = consultationStatus(status)
  return (
    <p className={cn('flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px]', className)}>
      <span className="inline-flex items-center gap-2 font-medium text-[#5A1D6A]">
        <span className={cn('h-2 w-2 flex-shrink-0 rounded-full', meta.dot)} aria-hidden="true" />
        {meta.label}
      </span>
      {withLine && <span className="text-gray-500">{meta.line}</span>}
    </p>
  )
}

/** Where a consultation sits on its way to the visit. Cancelled has no journey. */
export const CONSULTATION_STEPS = ['Request sent', 'Team review', 'Confirmed', 'Visit complete'] as const

/** Index of the last finished step (0 based), or -1 when cancelled. */
export function consultationStepIndex(status: string): number {
  switch (status) {
    case 'cancelled':
      return -1
    case 'confirmed':
      return 2
    case 'completed':
      return 3
    default:
      return 0
  }
}
