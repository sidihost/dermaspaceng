import type { ComponentType, ReactNode } from 'react'
import { cn } from '@/lib/utils'

type Icon = ComponentType<{ className?: string }>

/** One card on the booking page. Flat: a border, no gradient or shadow. */
export function BookingPanel({
  icon: Icon,
  title,
  note,
  aside,
  children,
}: {
  icon: Icon
  title: string
  note?: string
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-[#7B2D8E]/15 bg-white p-5">
      <div className="flex items-center gap-2.5">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-[#F6EEF9] text-[#7B2D8E]">
          <Icon className="h-4 w-4" />
        </span>
        <h2 className="min-w-0 flex-1 text-sm font-semibold text-gray-900">{title}</h2>
        {aside && <span className="shrink-0 text-[11.5px] font-medium text-gray-500">{aside}</span>}
      </div>
      {note && <p className="mt-2.5 text-pretty text-[12px] leading-relaxed text-gray-600">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

/**
 * `main` is the next step, `side` an alternative, `quiet` is for rare or
 * unavailable actions. Weight comes from fill, never from another hue.
 */
export function BookingAction({
  icon: Icon,
  label,
  hint,
  kind,
  onClick,
  disabled,
}: {
  icon: Icon
  label: string
  hint?: string
  kind: 'main' | 'side' | 'quiet'
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        'flex w-full gap-3 rounded-xl text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 disabled:cursor-not-allowed',
        kind === 'main' &&
          'items-center bg-[#7B2D8E] px-4 py-3.5 text-white hover:bg-[#6B2278] disabled:opacity-50',
        kind === 'side' &&
          'h-full flex-col gap-2 border border-[#7B2D8E]/20 px-3.5 py-3 text-[#4A1458] hover:border-[#7B2D8E]/50 hover:bg-[#F6EEF9] disabled:opacity-50',
        kind === 'quiet' &&
          'items-center px-1 text-gray-600 enabled:hover:text-[#4A1458] disabled:text-gray-500',
      )}
    >
      <Icon
        className={cn(
          'shrink-0',
          kind === 'main' ? 'h-5 w-5' : 'h-4 w-4',
          kind === 'side' && 'text-[#7B2D8E]',
        )}
      />
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold leading-snug">{label}</span>
        {hint && (
          <span
            className={cn(
              'mt-0.5 block text-[11.5px] leading-snug',
              kind === 'main' ? 'text-white/85' : 'text-gray-500',
            )}
          >
            {hint}
          </span>
        )}
      </span>
    </button>
  )
}

/** The line joins one event to the next and stops at the last one. */
export function BookingEvent({
  icon: Icon,
  label,
  time,
  ended,
}: {
  icon: Icon
  label: string
  time: string
  /** Outlined, for events that ended the booking early. */
  ended?: boolean
}) {
  return (
    <li className="group relative flex gap-3 pb-5 last:pb-0">
      <span
        aria-hidden
        className="absolute bottom-0 left-[15px] top-8 w-0.5 bg-[#E3CCEC] group-last:hidden"
      />
      <span
        className={cn(
          'relative grid h-8 w-8 shrink-0 place-items-center rounded-full',
          ended ? 'border-2 border-[#7B2D8E] bg-white text-[#7B2D8E]' : 'bg-[#7B2D8E] text-white',
        )}
      >
        <Icon className="h-4 w-4" />
      </span>
      <span className="min-w-0 pt-0.5">
        <span className="block text-sm font-medium leading-snug text-gray-900">{label}</span>
        <span className="mt-0.5 block text-[11.5px] tabular-nums text-gray-500">{time}</span>
      </span>
    </li>
  )
}
