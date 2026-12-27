import type { ReactNode } from 'react'
import { latticePattern, Rosette } from '@/components/membership/membership-ornaments'

/**
 * Support ticket ornaments
 * --------------------------------------------------------------
 * The lotus from the Dermaspace logo, drawn flat, tells the story of a
 * request: a bud when it is open, a full bloom once it is resolved.
 * Shared by the customer, admin and staff ticket pages.
 *
 * Brand plum, its tints and white only. No gradients, no shadows, no
 * sparkle or zap shapes.
 */

export type TicketStatus = 'open' | 'in_progress' | 'resolved' | 'closed'

export const STATUS_STAGES: { value: TicketStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
]

export const PRIORITY_LEVELS = [
  { value: 'low', label: 'Low' },
  { value: 'normal', label: 'Normal' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
] as const

/** Customers file tickets as "medium"; the team's name for it is "normal". */
export const normalisePriority = (priority: string) =>
  priority === 'medium' ? 'normal' : priority

export const statusLabel = (status: string) =>
  STATUS_STAGES.find((s) => s.value === status)?.label || status.replace(/_/g, ' ')

export const priorityLabel = (priority: string) =>
  PRIORITY_LEVELS.find((p) => p.value === normalisePriority(priority))?.label || priority

const stageOf = (status: string) =>
  Math.max(0, STATUS_STAGES.findIndex((s) => s.value === status))

const PETAL = 'M48 54C35 43 34 25 48 7C62 25 61 43 48 54Z'
// Back to front: each pair opens one stage after the pair in front of it.
const PETALS = [
  { angles: [-80, 80], opensAt: 2, tone: 3 },
  { angles: [-54, 54], opensAt: 2, tone: 2 },
  { angles: [-27, 27], opensAt: 1, tone: 1 },
  { angles: [0], opensAt: 0, tone: 0 },
]
const LOTUS_TONES = {
  plum: { petals: ['#7B2D8E', '#9B4DB0', '#C79BDB', '#DFC6EA'], gap: '#FFFFFF', bare: '#C79BDB' },
  white: { petals: ['#FFFFFF', '#F1E6F5', '#DFC6EA', '#C79BDB'], gap: '#7B2D8E', bare: '#C79BDB' },
}

/** The logo's lotus, opened as far as the request has come. */
export function Lotus({
  status,
  tone = 'plum',
  className = '',
}: {
  status: string
  tone?: keyof typeof LOTUS_TONES
  className?: string
}) {
  const stage = stageOf(status)
  const { petals, gap, bare } = LOTUS_TONES[tone]
  return (
    <svg aria-hidden="true" viewBox="0 0 96 64" fill="none" className={className}>
      {PETALS.map(({ angles, opensAt, tone: t }) =>
        angles.map((angle) => (
          <path
            key={angle}
            d={PETAL}
            transform={`rotate(${angle} 48 54)`}
            fill={stage >= opensAt ? petals[t] : gap}
            stroke={stage >= opensAt ? gap : bare}
            strokeWidth={stage >= opensAt ? 2 : 1.5}
          />
        )),
      )}
      {/* A closed request rests on still water. */}
      {stage === 3 && (
        <path d="M18 58H78M32 62.5H64" stroke={petals[0]} strokeWidth="2.4" strokeLinecap="round" />
      )}
    </svg>
  )
}

/** Four round petals; one more is filled for each priority level. */
export function PriorityPetals({ priority, className = '' }: { priority: string; className?: string }) {
  const level = PRIORITY_LEVELS.findIndex((p) => p.value === normalisePriority(priority))
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className={className}>
      {[[7.2, 16.8], [7.2, 7.2], [16.8, 7.2], [16.8, 16.8]].map(([cx, cy], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r="4"
          stroke="currentColor"
          strokeWidth="1.4"
          fill={i <= level ? 'currentColor' : 'none'}
        />
      ))}
    </svg>
  )
}

/** Portrait set in a scalloped seal, the shape of the site's title bars. */
export function PortraitSeal({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`relative shrink-0 ${className}`}>
      <svg aria-hidden="true" viewBox="0 0 100 100" fill="none" className="absolute inset-0 h-full w-full">
        <circle cx="50" cy="50" r="43" fill="#FFFFFF" />
        {Array.from({ length: 20 }, (_, i) => (
          <circle key={i} cx="50" cy="7.5" r="7" fill="#FFFFFF" transform={`rotate(${i * 18} 50 50)`} />
        ))}
        <circle cx="50" cy="50" r="41" stroke="#7B2D8E" strokeWidth="1.6" strokeDasharray="0.1 4.6" strokeLinecap="round" />
      </svg>
      <div className="absolute inset-[14%] flex items-center justify-center overflow-hidden rounded-full bg-[#F1E6F5] text-lg font-semibold text-[var(--derma-purple)]">
        {children}
      </div>
    </div>
  )
}

/** Hairline, diamond, content, diamond, hairline. */
export function PetalRule({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <span aria-hidden="true" className="h-px flex-1 bg-[#E4D3EC]" />
      <span aria-hidden="true" className="h-1.5 w-1.5 rotate-45 bg-[#C79BDB]" />
      {children}
      <span aria-hidden="true" className="h-1.5 w-1.5 rotate-45 bg-[#C79BDB]" />
      <span aria-hidden="true" className="h-px flex-1 bg-[#E4D3EC]" />
    </div>
  )
}

/** Tear line between two halves of a ticket. `pageClassName` is the page
 *  colour, so the two notches read as cut out of the paper. `vertical`
 *  tears off a plum panel: across it on phones, down its side on desktop. */
export function TearLine({ pageClassName, vertical = false }: { pageClassName: string; vertical?: boolean }) {
  const notch = `absolute h-6 w-6 rounded-full border border-[#E4D3EC] ${pageClassName}`
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none absolute inset-x-0 top-0 z-10 ${
        vertical ? 'xl:inset-x-auto xl:inset-y-0 xl:left-0' : ''
      }`}
    >
      <span
        className={`absolute inset-x-5 border-t-2 border-dashed ${
          vertical
            ? '-top-2 border-[#DFC6EA] xl:inset-x-auto xl:inset-y-5 xl:-left-2 xl:border-l-2 xl:border-t-0'
            : '-top-px border-[#C79BDB]'
        }`}
      />
      <span className={`${notch} -left-3 -top-3`} />
      <span className={`${notch} -right-3 -top-3 ${vertical ? 'xl:-left-3 xl:right-auto xl:top-auto xl:-bottom-3' : ''}`} />
    </div>
  )
}

/** Plum lattice with the big rosette, behind a ticket's headline. */
export function PlumPanel({ children, className = '', centred = false }: {
  children: ReactNode
  className?: string
  centred?: boolean
}) {
  return (
    <div
      className={`relative overflow-hidden bg-[var(--derma-purple)] text-white ${className}`}
      style={latticePattern('#FFFFFF', 0.12, 24)}
    >
      <Rosette
        opacity={0.22}
        className={`pointer-events-none absolute ${
          centred
            ? '-left-28 -top-6 h-56 w-56 sm:-left-40 sm:top-1/2 sm:h-80 sm:w-80 sm:-translate-y-1/2'
            : '-right-40 -top-40 h-80 w-80 xl:-right-52 xl:top-1/2 xl:h-[416px] xl:w-[416px] xl:-translate-y-1/2'
        }`}
      />
      {centred && (
        <Rosette
          opacity={0.22}
          className="pointer-events-none absolute -right-28 -top-6 h-56 w-56 sm:-right-40 sm:top-1/2 sm:h-80 sm:w-80 sm:-translate-y-1/2"
        />
      )}
      <div className="relative">{children}</div>
    </div>
  )
}

/**
 * The four stages as opening lotuses. With `onChange` each stage is a
 * button (team pages); without it, it is a read-only tracker (customer).
 */
export function StatusJourney({
  status,
  disabled,
  onChange,
  className = '',
}: {
  status: string
  disabled?: boolean
  onChange?: (value: string) => void
  className?: string
}) {
  const current = stageOf(status)
  return (
    <ol className={`relative grid grid-cols-4 ${className}`}>
      <span aria-hidden="true" className="absolute left-[12.5%] right-[12.5%] top-[27px] h-0.5 bg-[#E4D3EC]">
        <span className="block h-full bg-[var(--derma-purple)]" style={{ width: `${(current / 3) * 100}%` }} />
      </span>
      {STATUS_STAGES.map(({ value, label }, i) => {
        const active = status === value
        const stage = (
          <>
            <span
              aria-hidden="true"
              className={`flex h-12 w-12 items-center justify-center rounded-full border-2 transition-colors ${
                active
                  ? 'border-[var(--derma-purple)] bg-[var(--derma-purple)]'
                  : i < current
                    ? 'border-[var(--derma-purple)] bg-white'
                    : 'border-[#E4D3EC] bg-white group-hover:border-[#C79BDB]'
              }`}
            >
              <Lotus status={value} tone={active ? 'white' : 'plum'} className="w-8" />
            </span>
            <span
              className={`mt-1.5 whitespace-nowrap text-xs leading-tight ${
                active ? 'font-semibold text-[var(--derma-purple)]' : 'font-medium text-gray-600'
              }`}
            >
              {label}
            </span>
          </>
        )
        return (
          <li key={value} aria-current={!onChange && active ? 'step' : undefined} className="relative">
            {onChange ? (
              <button
                type="button"
                onClick={() => onChange(value)}
                disabled={disabled || active}
                aria-pressed={active}
                className="group flex w-full flex-col items-center rounded-xl py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--derma-purple)]/40 disabled:cursor-default"
              >
                {stage}
              </button>
            ) : (
              <div className="flex flex-col items-center py-1">{stage}</div>
            )}
          </li>
        )
      })}
    </ol>
  )
}

export function PriorityPicker({
  priority,
  disabled,
  onChange,
}: {
  priority: string
  disabled: boolean
  onChange: (value: string) => void
}) {
  return (
    <ul className="grid grid-cols-4 gap-1 rounded-xl bg-[#F7F1FA] p-1">
      {PRIORITY_LEVELS.map(({ value, label }) => {
        const active = normalisePriority(priority) === value
        return (
          <li key={value}>
            <button
              type="button"
              onClick={() => onChange(value)}
              disabled={disabled || active}
              aria-pressed={active}
              className={`flex min-h-14 w-full flex-col items-center justify-center gap-1 rounded-lg text-xs transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--derma-purple)]/40 disabled:cursor-default ${
                active
                  ? 'bg-[var(--derma-purple)] font-semibold text-white'
                  : 'font-medium text-gray-600 hover:bg-white'
              }`}
            >
              <PriorityPetals
                priority={value}
                className={`h-5 w-5 ${active ? 'text-white' : 'text-[var(--derma-purple-light)]'}`}
              />
              {label}
            </button>
          </li>
        )
      })}
    </ul>
  )
}
