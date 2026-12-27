import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { HairStage } from '@/components/laser/hair-stage'

/** Opening of the laser page: the visitor holds the laser. */
export function LaserHero({ greeting, subtitle }: { greeting?: string; subtitle: string }) {
  return (
    <section className="overflow-hidden bg-[#7B2D8E] text-white md:bg-[#4A1458]">
      <div className="mx-auto max-w-5xl md:grid md:grid-cols-[1fr_440px] md:gap-x-12 md:pl-4">
        <div className="px-4 pb-4 pt-6 text-center md:self-end md:px-0 md:pb-0 md:text-left">
          <p className="text-xs font-semibold text-[#EBDCF2]">{greeting ?? 'Laser technology'}</p>
          <h1 className="mt-1.5 text-[26px] font-bold leading-tight tracking-tight md:text-4xl">
            Go on, <span className="font-serif italic text-[#EBDCF2]">hold the laser.</span>
          </h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[#EBDCF2] md:text-base">
            Slide it over her skin and watch the hair go.
          </p>
        </div>

        <div className="md:col-start-2 md:row-span-2 md:row-start-1">
          <HairStage />
        </div>

        <div className="px-4 pb-8 pt-6 text-center md:self-start md:px-0 md:pt-6 md:text-left">
          <p className="mx-auto max-w-[40ch] text-pretty text-sm leading-relaxed text-[#EBDCF2] md:mx-0">{subtitle}</p>
          <div className="mx-auto mt-5 grid w-full max-w-xs grid-cols-2 gap-3 md:mx-0">
            <Link
              href="/booking"
              className="group inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-[#7B2D8E] outline-none transition-colors hover:bg-[#F6EEF9] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#4A1458]"
            >
              Book now
              <ArrowRight className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-0.5" aria-hidden />
            </Link>
            <a
              href="#pricing"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#C79BDB] px-4 text-sm font-semibold text-white outline-none transition-colors hover:border-white focus-visible:ring-2 focus-visible:ring-white"
            >
              See prices
            </a>
          </div>
        </div>
      </div>
    </section>
  )
}
