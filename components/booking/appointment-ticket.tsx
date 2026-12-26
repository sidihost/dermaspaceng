import type { ReactNode } from 'react'
import { MapPin } from 'lucide-react'

export interface TicketLine {
  key: string
  name: string
  option?: string
  detail: string
  price: string
}

const endTime = (start: string, minutes: number) => {
  const [h, m] = start.split(':').map(Number)
  const total = h * 60 + m + minutes
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`
}

/**
 * The appointment as a small ticket: when and where in one block, one line
 * per treatment, then the money under the tear line. No photo, so the whole
 * review stays close to one phone screen.
 */
export function AppointmentTicket({
  dateISO,
  time,
  minutes,
  branch,
  address,
  lines,
  total,
  className = '',
}: {
  dateISO: string
  time: string
  minutes: number
  branch: string
  address?: string
  lines: TicketLine[]
  /** The money part under the tear line. */
  total: ReactNode
  className?: string
}) {
  const date = new Date(`${dateISO}T00:00:00.000Z`)
  const part = (options: Intl.DateTimeFormatOptions) =>
    date.toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })

  return (
    <div className={`overflow-hidden rounded-2xl border border-[#E4D3EC] bg-white ${className}`}>
      <div className="flex items-center gap-3 px-3.5 py-3">
        <div
          aria-hidden="true"
          className="w-[52px] shrink-0 self-start overflow-hidden rounded-xl bg-[#7B2D8E] text-center text-white"
        >
          <p className="bg-[#4A1458] py-1 text-[11px] font-semibold leading-none">
            {part({ weekday: 'short' })}
          </p>
          <p className="pt-1.5 text-[22px] font-bold leading-none tabular-nums">{date.getUTCDate()}</p>
          <p className="pb-1.5 pt-0.5 text-[11px] font-medium leading-none text-[#EBDCF2]">
            {part({ month: 'short' })}
          </p>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[17px] font-bold leading-tight tabular-nums text-gray-900">
            {time} to {endTime(time, minutes)}
          </p>
          <p className="sr-only">
            {part({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
          </p>
          <p className="mt-1 flex items-center gap-1 text-[13px] font-semibold leading-snug text-gray-900">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#7B2D8E]" aria-hidden="true" />
            {branch}
          </p>
          {address ? (
            <p className="text-[12px] leading-snug tracking-tight text-gray-600">{address}</p>
          ) : null}
        </div>
      </div>

      <ul className="mx-3.5 border-t border-[#F1E8F5] py-1.5">
        {lines.map((line) => (
          <li key={line.key} className="flex items-start justify-between gap-2 py-1.5">
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-snug tracking-tight text-gray-900">{line.name}</p>
              <p className="text-[12px] leading-snug text-gray-600">
                {line.option ? (
                  <span className="font-medium text-[#7B2D8E]">{line.option}, </span>
                ) : null}
                {line.detail}
              </p>
            </div>
            <span className="shrink-0 text-sm font-semibold leading-snug tabular-nums text-gray-900">
              {line.price}
            </span>
          </li>
        ))}
      </ul>

      {/* Tear line */}
      <div className="relative bg-[#F7F1FA]">
        <span
          aria-hidden="true"
          className="absolute inset-x-4 top-0 border-t-2 border-dashed border-[#C79BDB]"
        />
        <span
          aria-hidden="true"
          className="absolute -left-2.5 -top-2.5 h-5 w-5 rounded-full border border-[#E4D3EC] bg-white"
        />
        <span
          aria-hidden="true"
          className="absolute -right-2.5 -top-2.5 h-5 w-5 rounded-full border border-[#E4D3EC] bg-white"
        />
        <div className="px-3.5 py-3">{total}</div>
      </div>
    </div>
  )
}
