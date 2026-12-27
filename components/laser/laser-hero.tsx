import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'

/** Opening of the laser page: solid plum beside a full-height portrait. */
export function LaserHero({ greeting, subtitle }: { greeting?: string; subtitle: string }) {
  return (
    <section className="bg-[#4A1458] text-white">
      <div className="grid md:min-h-[480px] md:grid-cols-2">
        <div className="flex flex-col justify-center px-5 pb-9 pt-10 sm:px-8 md:py-14 lg:pr-14 md:pl-[max(2rem,calc((100vw-72rem)/2+1rem))]">
          <p className="text-sm font-semibold text-[#D9B8E6]">{greeting ?? 'Laser technology'}</p>
          <h1 className="mt-3 text-balance text-[34px] font-bold leading-[1.08] tracking-tight sm:text-[42px] lg:text-[52px]">
            Smooth, glowing skin.
            <span className="block font-serif italic text-[#EBDCF2]">Made for melanin.</span>
          </h1>
          <p className="mt-4 max-w-[44ch] text-pretty text-[15px] leading-relaxed text-[#EBDCF2]">
            {subtitle}
          </p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link
              href="/booking"
              className="group inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#7B2D8E] outline-none transition-colors hover:bg-[#F6EEF9] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#4A1458]"
            >
              Book a session
              <ArrowRight
                className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-0.5"
                aria-hidden
              />
            </Link>
            <a
              href="#pricing"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#C79BDB] px-6 text-sm font-semibold text-white outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
            >
              See prices
            </a>
          </div>
          <dl className="mt-8 grid grid-cols-3 gap-4 border-t border-white/20 pt-5">
            {[
              ['From', '\u20A620,000'],
              ['A session', '20 min to 1 hr'],
              ['For', 'Women and men'],
            ].map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-[#D9B8E6]">{label}</dt>
                <dd className="mt-1 text-sm font-semibold leading-snug sm:text-base">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="relative aspect-[5/4] overflow-hidden md:aspect-auto">
          <Image
            src="/images/laser/laser-glow-portrait.jpg"
            alt="Smiling woman with smooth, glowing dark skin"
            fill
            priority
            quality={90}
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover object-[50%_12%]"
          />
        </div>
      </div>
    </section>
  )
}
