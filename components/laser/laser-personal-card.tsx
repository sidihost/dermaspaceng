import { useLiveTreatments } from '@/components/previews/use-live-treatments'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { Booking } from '@/hooks/use-user-personalization'
import { SectionTitle } from '@/components/laser/section-title'
import { isPricedLaser, lastLaserVisit, laserSuggestion } from './personalization'

const visitDate = (date: string) =>
  new Intl.DateTimeFormat('en-NG', { day: 'numeric', month: 'long', timeZone: 'Africa/Lagos' }).format(new Date(date))

/** What a signed-in customer sees first: their last laser visit and what to look at next. */
export function LaserPersonalCard({ firstName, bookings, concerns }: {
  firstName: string; bookings: Booking[]; concerns: string[]
}) {
  const last = lastLaserVisit(bookings)
  const services = last?.services.filter(isPricedLaser) ?? []
  const { catalog } = useLiveTreatments()
  const next = laserSuggestion(concerns, catalog)
  return (
    <section aria-label="Your laser care" className="isolate bg-white px-4 pt-8 md:pt-12">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[32px] bg-[#EBDCF2] lg:grid-cols-2">
        <div className="p-6 lg:p-10">
          <SectionTitle lead={last ? 'Pick up where you left off,' : 'Plan your first session,'} accent={`${firstName}.`} />
          {last ? (
            <>
              <p className="mt-5 text-sm text-[#4A1458]">Your last visit, {visitDate(last.appointmentDate)}</p>
              <ul className="mt-3 space-y-2">
                {services.map((s) => (
                  <li key={s.treatmentId}>
                    <Link href={`/booking?treatment=${encodeURIComponent(s.treatmentId)}&category=${encodeURIComponent(s.categoryId)}`}
                      className="flex min-h-14 items-center justify-between gap-3 rounded-full bg-white py-1.5 pl-5 pr-1.5 text-[#4A1458] outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 focus-visible:ring-offset-[#EBDCF2]"
                      aria-label={`Book ${s.treatmentName} again`}>
                      <span className="text-[15px] font-semibold leading-tight">{s.treatmentName}</span>
                      <span className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-[#7B2D8E] px-4 text-sm font-semibold text-white">
                        Book again <ArrowRight className="size-4" aria-hidden />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-4 text-[15px] leading-relaxed text-[#4A1458]">Start with a consultation and we’ll help you choose the right area.</p>
          )}
          <Link href="/dashboard?tab=bookings" className="mt-3 inline-flex min-h-11 items-center text-sm font-semibold text-[#7B2D8E] underline underline-offset-4">See all your bookings</Link>
        </div>
        <a href={next.href} className="group flex items-end gap-4 bg-[#7B2D8E] pl-6 text-white outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-white lg:pl-10">
          <span className="min-w-0 flex-1 py-6 lg:py-10">
            <span className="block text-sm text-[#EBDCF2]">Next for you</span>
            <span className="mt-1 block font-serif text-[30px] font-bold italic leading-[1.05] lg:text-[44px]">{next.title}</span>
            <span className="mt-3 block text-sm leading-relaxed text-[#EBDCF2]">{next.text}</span>
            <span className="mt-4 inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold underline-offset-4 group-hover:underline">
              From ₦{next.from} <ArrowRight className="size-4" aria-hidden />
            </span>
          </span>
          <span className="relative h-[220px] w-[42%] shrink-0 self-end overflow-hidden rounded-tl-[80px] bg-[#5A1D6A] md:h-[300px] md:w-[32%] lg:h-[400px] lg:w-[42%] lg:rounded-tl-[120px]">
            <Image src={next.picture} alt="" fill sizes="(max-width: 1023px) 42vw, 280px" className="object-cover object-top" />
          </span>
        </a>
      </div>
    </section>
  )
}
