import Link from 'next/link'
import Image from 'next/image'
import type { ReactNode } from 'react'
import { ArrowRight } from 'lucide-react'
import { BrandButterfly } from '@/components/shared/brand-butterfly'

export interface ShowcaseItem {
  id: string
  href: string
  image: string
  position?: string
  title: string
  /** Why this is here, or what it is. */
  note: string
  detail?: string
}

interface TreatmentShowcaseProps {
  headingId: string
  heading: string
  /** The line under the heading. */
  intro: ReactNode
  /** The way out for someone who wants something else. */
  action: { label: string; href: string }
  listLabel: string
  items: ShowcaseItem[]
  /** What makes the first one special. Leave out when nothing does. */
  leadLabel?: string
  className?: string
  children?: ReactNode
}

const FOCUS = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white'
const ZOOM = 'object-cover transition-transform duration-700 motion-safe:group-hover:scale-[1.04]'

/** A plum room with one large treatment photo, and the rest as portraits: swiped on a phone, in a row on a wide screen. */
export function TreatmentShowcase({
  headingId, heading, intro, action, listLabel, items, leadLabel, className = '', children,
}: TreatmentShowcaseProps) {
  const [lead, ...rest] = items
  if (!lead) return null

  return (
    <section aria-labelledby={headingId} className={`relative overflow-hidden bg-derma-900 py-12 text-white lg:py-20 ${className}`}>
      <BrandButterfly className="pointer-events-none absolute -right-14 -top-10 h-56 w-56 text-derma-800 lg:-left-24 lg:right-auto lg:top-40 lg:h-[26rem] lg:w-[26rem]" />
      <div className="relative mx-auto max-w-7xl px-4">
        {children}
        <div className="grid gap-7 lg:grid-cols-2 lg:gap-14">
          <div className="lg:flex lg:flex-col lg:justify-center">
            <h2 id={headingId} className="max-w-[11ch] text-balance text-4xl font-bold leading-[1.08] tracking-tight lg:text-6xl">
              {heading}
            </h2>
            <div className="mt-3 max-w-md text-[15px] leading-relaxed text-derma-200 lg:mt-5 lg:text-lg">{intro}</div>
            <Link
              href={action.href}
              className={`mt-8 hidden min-h-12 items-center gap-2 self-start rounded-full bg-white px-6 text-[15px] font-semibold text-derma-800 transition-colors hover:bg-derma-100 lg:inline-flex ${FOCUS}`}
            >
              {action.label}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <Link
            href={lead.href}
            className={`group block rounded-[2rem] ${FOCUS}`}
          >
            <span className="relative block aspect-square w-full overflow-hidden rounded-[2rem] bg-derma-800 sm:aspect-[4/3] lg:aspect-[6/5]">
              <Image
                src={lead.image}
                alt=""
                fill
                quality={90}
                sizes="(max-width: 1024px) 100vw, 620px"
                className={ZOOM}
                style={{ objectPosition: lead.position ?? '50% 30%' }}
              />
            </span>
            <span className="relative mx-3 -mt-10 flex items-center gap-4 rounded-3xl bg-white p-5 sm:mx-6 lg:mx-8 lg:p-6">
              <span className="min-w-0 flex-1">
                {leadLabel && <span className="mb-1 block text-[13px] font-semibold text-derma-600">{leadLabel}</span>}
                <span className="block text-balance text-[22px] font-bold leading-tight tracking-tight text-gray-900 lg:text-[26px]">
                  {lead.title}
                </span>
                <span className="mt-1.5 block text-sm leading-snug text-gray-700">{lead.note}</span>
                {lead.detail && <span className="mt-1 block text-sm font-semibold tabular-nums text-gray-900">{lead.detail}</span>}
              </span>
              <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-derma-600 text-white transition-colors group-hover:bg-derma-800">
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </span>
            </span>
          </Link>
        </div>

        {rest.length > 0 && (
          <ul
            aria-label={listLabel}
            className="-mx-4 mt-6 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 py-1 [scrollbar-width:none] lg:mx-0 lg:mt-10 lg:grid lg:grid-cols-5 lg:gap-5 lg:overflow-visible lg:p-0 [&::-webkit-scrollbar]:hidden"
          >
            {rest.map((item) => (
              <li key={item.id} className="w-[58vw] max-w-60 flex-shrink-0 snap-start lg:w-auto lg:max-w-none">
                <Link href={item.href} className={`group block rounded-3xl ${FOCUS}`}>
                  <span className="relative block aspect-[4/5] w-full overflow-hidden rounded-3xl bg-derma-800">
                    <Image
                      src={item.image}
                      alt=""
                      fill
                      quality={85}
                      sizes="240px"
                      className={ZOOM}
                      style={{ objectPosition: item.position ?? '50% 30%' }}
                    />
                  </span>
                  <span className="mt-3.5 block text-base font-semibold leading-snug text-white">{item.title}</span>
                  <span className="mt-1 block text-sm leading-snug text-derma-200">{item.note}</span>
                  {item.detail && <span className="mt-1 block text-sm tabular-nums text-white">{item.detail}</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}

        <Link
          href={action.href}
          className={`mt-8 flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-6 text-[15px] font-semibold text-derma-800 sm:inline-flex lg:hidden ${FOCUS}`}
        >
          {action.label}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}
