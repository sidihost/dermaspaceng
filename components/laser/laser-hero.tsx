import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, Tag, Timer, Users } from 'lucide-react'
import { HERO_PICTURE } from '@/components/laser/laser-pictures'

const FACTS = [
  { icon: Tag, label: 'From', value: '\u20A620,000' },
  { icon: Timer, label: 'A session', value: '20 min to 1 hr' },
  { icon: Users, label: 'For', value: 'Women and men' },
]

/** Opening of the laser page: the treatment itself, edge to edge. */
export function LaserHero({ greeting, subtitle }: { greeting?: string; subtitle: string }) {
  return (
    <section className="overflow-hidden bg-[#4A1458] text-white">
      <div className="md:grid md:grid-cols-2">
        <div className="relative aspect-[13/11] overflow-hidden rounded-b-[50%_11%] bg-[#9A5BAA] md:order-2 md:aspect-auto md:min-h-[520px] md:rounded-none md:rounded-l-[11%_50%]">
          <Image
            src={HERO_PICTURE.src}
            alt={HERO_PICTURE.alt}
            fill
            priority
            quality={90}
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover object-[50%_28%]"
          />
        </div>

        <div className="px-4 pb-8 pt-6 text-center md:flex md:max-w-[448px] md:flex-col md:justify-center md:justify-self-end md:py-14 md:pr-10 md:text-left">
          <p className="text-xs font-semibold text-[#D9B8E6]">{greeting ?? 'Laser technology'}</p>
          <h1 className="mt-2 text-2xl font-bold leading-tight tracking-tight md:text-3xl">
            Smooth, glowing skin.
            <span className="block font-serif italic text-[#EBDCF2]">For everyone.</span>
          </h1>
          <p className="mx-auto mt-2 max-w-[40ch] text-pretty text-sm leading-relaxed text-[#EBDCF2] md:mx-0">
            {subtitle}
          </p>
          <div className="mx-auto mt-5 grid w-full max-w-xs grid-cols-2 gap-3 md:mx-0">
            <Link
              href="/booking"
              className="group inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-[#7B2D8E] outline-none transition-colors hover:bg-[#F6EEF9] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#4A1458]"
            >
              Book now
              <ArrowRight
                className="h-4 w-4 transition-transform motion-safe:group-hover:translate-x-0.5"
                aria-hidden
              />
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

      <div className="relative bg-[#7B2D8E]">
        <dl className="mx-auto grid max-w-4xl grid-cols-3 px-2 md:px-4">
          {FACTS.map((f, i) => (
            <div
              key={f.label}
              className={`flex flex-col items-center px-1.5 py-3.5 text-center md:flex-row md:justify-center md:gap-3 md:py-4 md:text-left ${
                i ? 'border-l border-[#9A5BAA]' : ''
              }`}
            >
              <f.icon className="size-5 text-[#EBDCF2]" strokeWidth={1.75} aria-hidden />
              <div className="mt-1 md:mt-0">
                <dt className="text-[11px] text-[#EBDCF2]">{f.label}</dt>
                <dd className="text-balance text-xs font-semibold leading-snug sm:text-sm">{f.value}</dd>
              </div>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}
