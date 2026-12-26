import type { ReactNode } from 'react'
import Image from 'next/image'
import { MapPin } from 'lucide-react'
import { TickDisc, delay, motion } from '@/components/previews/preview-parts'
import { endTime } from '@/components/previews/preview-data'

export interface TicketLine {
  key: string
  name: string
  option?: string
  detail: string
  price: string
}

/**
 * The appointment as a ticket: when, where, what and the total. Used on the
 * booking page's review step and at the end of the homepage preview, so the
 * preview shows the summary people really get.
 */
export function AppointmentTicket({
  dateISO,
  time,
  minutes,
  branch,
  address,
  photo,
  lines,
  total,
  className = '',
}: {
  dateISO: string
  time: string
  minutes: number
  branch: string
  address?: string
  photo?: string | null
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
      {photo ? (
        <div className={`${motion.fade} relative h-32 bg-[#EBDCF2] sm:h-44`}>
          {photo.startsWith('/') ? (
            <Image
              src={photo}
              alt={`Dermaspace ${branch}`}
              fill
              sizes="(max-width: 768px) 100vw, 720px"
              className="object-cover object-[50%_42%] sm:object-[50%_24%]"
            />
          ) : (
            // Branch photos added in admin can live on any host.
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photo}
              alt={`Dermaspace ${branch}`}
              className="absolute inset-0 h-full w-full object-cover"
            />
          )}
        </div>
      ) : null}

      <div className="flex items-center gap-3 px-4 pb-3 pt-4">
        <div
          className={`${motion.pop} w-14 shrink-0 overflow-hidden rounded-xl bg-[#7B2D8E] text-center text-white`}
        >
          <p className="bg-[#4A1458] py-1 text-[11px] font-semibold leading-none">
            {part({ weekday: 'short' })}
          </p>
          <p className="pt-1.5 text-[22px] font-bold leading-none tabular-nums">{date.getUTCDate()}</p>
          <p className="pb-1.5 pt-0.5 text-[11px] font-medium leading-none text-[#EBDCF2]">
            {part({ month: 'short' })}
          </p>
        </div>
        <div className={`${motion.rise} min-w-0 flex-1`} style={delay(100)}>
          <p className="whitespace-nowrap text-[17px] font-bold leading-tight tabular-nums text-gray-900 sm:text-lg">
            {time} to {endTime(time, minutes)}
          </p>
          <p className="mt-0.5 text-[13px] text-gray-600">
            {part({ weekday: 'long', day: 'numeric', month: 'short' }).replace(',', '')}
          </p>
        </div>
        <TickDisc wait={350} />
      </div>

      <div
        className={`${motion.rise} mx-4 flex items-center gap-3 border-t border-[#F1E8F5] py-3`}
        style={delay(300)}
      >
        <span className="flex w-14 shrink-0 justify-center text-[#7B2D8E]">
          <MapPin className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-gray-900">{branch}</p>
          {address ? <p className="text-[12px] leading-snug text-gray-600">{address}</p> : null}
        </div>
        <TickDisc wait={650} />
      </div>

      <ul className="mx-4 border-t border-[#F1E8F5] py-1">
        {lines.map((line, i) => (
          <li
            key={line.key}
            className={`${motion.rise} flex items-start justify-between gap-3 py-2`}
            style={delay(600 + i * 120)}
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-snug text-gray-900">{line.name}</p>
              {line.option ? (
                <p className="mt-0.5 text-[12px] font-medium text-[#7B2D8E]">{line.option}</p>
              ) : null}
              <p className="mt-0.5 text-[12px] text-gray-600">{line.detail}</p>
            </div>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-gray-900">{line.price}</span>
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
        <div className="px-4 pb-3.5 pt-4">{total}</div>
      </div>
    </div>
  )
}
