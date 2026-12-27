import { CalendarDays, ClipboardList, Flower2, Ticket, Wallet, type LucideIcon } from 'lucide-react'
import { ButterflyLogo } from '@/components/shared/butterfly-logo'

interface Connection {
  icon: LucideIcon
  name: string
  copy: string
  /** Assistant tools that read or change this part of the site. */
  tools: string[]
}

export const CONNECTIONS: Connection[] = [
  {
    icon: CalendarDays,
    name: 'Calendar',
    copy: 'Today\u2019s date and the day you mean',
    tools: ['getCurrentDateTime'],
  },
  {
    icon: Flower2,
    name: 'Treatments',
    copy: 'Real services, times and prices',
    tools: ['getServices'],
  },
  {
    icon: Ticket,
    name: 'Your visits',
    copy: 'Books, finds and moves appointments',
    tools: ['createBooking', 'getBookings', 'rescheduleBooking'],
  },
  {
    icon: Wallet,
    name: 'Your wallet',
    copy: 'Balance and top-ups with Paystack',
    tools: ['getWalletBalance', 'fundWallet'],
  },
  {
    icon: ClipboardList,
    name: 'Consultation',
    copy: 'A therapist looks at your skin',
    tools: ['getConsultation'],
  },
]

/**
 * What Derma AI is connected to. The parts used by the request playing
 * above light up as each step finishes.
 */
export function AIConnections({ used, request }: { used: string[]; request: string }) {
  return (
    <div className="mx-auto mt-10 max-w-xl rounded-[28px] bg-[#FAF6FC] px-5 py-7 sm:px-8 lg:mt-14 lg:max-w-none lg:px-10 lg:py-10">
      <div className="lg:text-center">
        <h3 className="text-xl font-semibold leading-tight text-gray-900 lg:text-2xl">
          One chat, connected to your <span className="text-[#7B2D8E]">whole visit</span>
        </h3>
        <p className="mt-2 text-sm leading-relaxed text-gray-600">
          You send one message. Derma AI checks each part it needs.
        </p>
      </div>

      <div className="mt-6 lg:mt-8">
        <div className="relative z-10 flex w-fit max-w-full items-center gap-2.5 rounded-full bg-[#7B2D8E] py-1.5 pl-1.5 pr-4 text-white lg:mx-auto">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white text-[#7B2D8E]">
            <ButterflyLogo className="h-5 w-5" />
          </span>
          <span className="min-w-0 text-sm font-semibold leading-snug">{request}</span>
        </div>

        <ul className="ml-[23px] pt-3 lg:ml-0 lg:grid lg:grid-cols-5 lg:pt-8">
          {CONNECTIONS.map((c, i) => {
            const on = c.tools.some((t) => used.includes(t))
            const last = i === CONNECTIONS.length - 1
            const laterOn = CONNECTIONS.slice(i + 1).some((x) => x.tools.some((t) => used.includes(t)))
            const line = on ? 'border-[#7B2D8E]' : 'border-[#D9B8E6]'
            return (
              <li key={c.name} className="relative py-2 pl-9 lg:px-2 lg:pb-0 lg:pt-8 lg:text-center">
                {/* Phones: a trunk down the side with a curve to each part. */}
                {!last && (
                  <span
                    aria-hidden
                    className={`absolute -top-3 bottom-0 left-0 w-0.5 transition-colors duration-500 lg:hidden ${laterOn ? 'bg-[#7B2D8E]' : 'bg-[#D9B8E6]'}`}
                  />
                )}
                <span
                  aria-hidden
                  className={`absolute -top-3 left-0 h-[calc(50%+12px)] w-9 rounded-bl-2xl border-b-2 border-l-2 transition-colors duration-500 lg:hidden ${line}`}
                />
                {/* Large screens: one bar across with a drop to each part. */}
                <span
                  aria-hidden
                  className={`absolute top-0 hidden h-0.5 bg-[#D9B8E6] lg:block ${
                    i === 0 ? 'left-1/2 right-0' : last ? 'left-0 right-1/2' : 'inset-x-0'
                  }`}
                />
                {i === 2 && (
                  <span
                    aria-hidden
                    className="absolute -top-8 left-1/2 hidden h-8 w-0.5 -translate-x-1/2 bg-[#D9B8E6] lg:block"
                  />
                )}
                <span
                  aria-hidden
                  className={`absolute left-1/2 top-0 hidden h-8 -translate-x-1/2 border-l-2 transition-colors duration-500 lg:block ${line}`}
                />

                <div className="flex items-center gap-3 lg:flex-col lg:gap-2.5">
                  <span
                    className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-xl transition-colors duration-500 ${
                      on ? 'bg-[#7B2D8E] text-white' : 'bg-[#EBDCF2] text-[#7B2D8E]'
                    }`}
                  >
                    <c.icon className="h-5 w-5" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold leading-tight text-gray-900">{c.name}</p>
                    <p className="mt-1 text-pretty text-[13px] leading-snug text-gray-600">{c.copy}</p>
                  </div>
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
