import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { Booking } from '@/hooks/use-user-personalization'
import { isPricedLaser, lastLaserVisit, laserSuggestion } from './personalization'

export function LaserPersonalCard({ firstName, bookings, concerns }: {
  firstName: string; bookings: Booking[]; concerns: string[]
}) {
  const last = lastLaserVisit(bookings)
  const services = last?.services.filter(isPricedLaser) ?? []
  const suggestion = laserSuggestion(concerns)
  return (
    <section aria-label="Your laser care" className="isolate bg-white px-4 pt-7">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[28px] bg-[#F6EEF9] md:grid-cols-[1fr_1fr]">
        <div className="p-6 md:p-8">
          <p className="text-sm font-semibold text-[#7B2D8E]">Your laser care</p>
          <h2 className="mt-2 text-3xl font-bold leading-tight tracking-tight text-gray-900">
            A little more <span className="font-serif italic text-[#7B2D8E]">you, {firstName}.</span>
          </h2>
          {last ? (
            <>
              <p className="mt-4 text-xs text-gray-600">Last laser visit · {new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' }).format(new Date(last.appointmentDate))}</p>
              <ul className="mt-2 space-y-3">
                {services.map((s) => (
                  <li key={s.treatmentId} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-gray-900">{s.treatmentName}</span>
                    <Link href={`/booking?treatment=${encodeURIComponent(s.treatmentId)}&category=${encodeURIComponent(s.categoryId)}`}
                      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-[#7B2D8E] px-4 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]"
                      aria-label={`Book ${s.treatmentName} again`}>
                      Book again <ArrowRight className="size-3.5" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : <p className="mt-4 text-sm leading-relaxed text-gray-600">No completed laser visits yet. Start with a consultation; we’ll help you find your fit.</p>}
          <Link href="/dashboard?tab=bookings" className="mt-3 inline-flex min-h-11 items-center text-xs font-semibold text-[#7B2D8E] underline underline-offset-4">Your bookings</Link>
        </div>
        <div className="flex flex-col justify-center bg-[#EBDCF2] p-6 md:p-8">
          <h3 className="font-serif text-2xl italic leading-tight text-[#7B2D8E]">{suggestion.title}</h3>
          <p className="mt-3 text-sm leading-relaxed text-[#4A1458]">{suggestion.text}</p>
          <a href={suggestion.href} className="mt-4 inline-flex min-h-11 items-center gap-2 self-start text-sm font-semibold text-[#7B2D8E] underline underline-offset-4">See areas & prices <ArrowRight className="size-4" aria-hidden /></a>
        </div>
      </div>
    </section>
  )
}
