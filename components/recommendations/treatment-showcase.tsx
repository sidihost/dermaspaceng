import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight } from 'lucide-react'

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
  label: string
  items: ShowcaseItem[]
  /** What makes the first one special. Leave out when nothing does. */
  leadLabel?: string
}

const FOCUS =
  'outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-derma-600'

/** One treatment gets the big photo, the rest swipe on a phone and line up beside it on a wide screen. */
export function TreatmentShowcase({ label, items, leadLabel }: TreatmentShowcaseProps) {
  const [lead, ...rest] = items
  if (!lead) return null

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-6">
      <Link href={lead.href} className={`group flex flex-col overflow-hidden rounded-3xl bg-white ${FOCUS}`}>
        <span className="relative block aspect-[4/3] w-full overflow-hidden bg-derma-100 sm:aspect-[16/9] lg:aspect-auto lg:min-h-72 lg:flex-1">
          <Image
            src={lead.image}
            alt=""
            fill
            quality={90}
            sizes="(max-width: 1024px) 100vw, 680px"
            className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.03]"
            style={{ objectPosition: lead.position ?? '50% 30%' }}
          />
          {leadLabel && (
            <span className="absolute left-4 top-4 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-derma-600">
              {leadLabel}
            </span>
          )}
        </span>
        <span className="flex items-center gap-4 p-5 lg:p-6">
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium leading-snug text-derma-600">{lead.note}</span>
            <span className="mt-1 block text-xl font-bold leading-tight tracking-tight text-gray-900 lg:text-2xl">
              {lead.title}
            </span>
            {lead.detail && <span className="mt-1.5 block text-sm tabular-nums text-gray-600">{lead.detail}</span>}
          </span>
          <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-full bg-derma-600 text-white transition-colors group-hover:bg-derma-800">
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </span>
        </span>
      </Link>

      {rest.length > 0 && (
        <ul
          aria-label={label}
          className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 py-1 [scrollbar-width:none] lg:mx-0 lg:flex-col lg:overflow-visible lg:p-0 [&::-webkit-scrollbar]:hidden"
        >
          {rest.map((item) => (
            <li key={item.id} className="flex w-[44vw] max-w-52 flex-shrink-0 snap-start lg:w-auto lg:max-w-none lg:flex-1">
              <Link
                href={item.href}
                className={`group flex w-full flex-col overflow-hidden rounded-2xl bg-white lg:flex-row lg:items-center lg:gap-4 lg:p-2.5 lg:pr-5 ${FOCUS} focus-visible:outline-offset-2`}
              >
                <span className="relative block aspect-square w-full flex-shrink-0 overflow-hidden bg-derma-100 lg:h-20 lg:w-24 lg:rounded-xl">
                  <Image
                    src={item.image}
                    alt=""
                    fill
                    quality={85}
                    sizes="(max-width: 1024px) 44vw, 96px"
                    className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.03]"
                    style={{ objectPosition: item.position ?? '50% 30%' }}
                  />
                </span>
                <span className="block min-w-0 flex-1 p-3 lg:p-0">
                  <span className="block text-sm font-semibold leading-snug text-gray-900 lg:text-[15px]">{item.title}</span>
                  <span className="mt-0.5 block text-xs font-medium leading-snug text-derma-600 lg:text-[13px]">{item.note}</span>
                  {item.detail && <span className="mt-1 block text-xs tabular-nums text-gray-600">{item.detail}</span>}
                </span>
                <ArrowRight
                  className="hidden h-4 w-4 flex-shrink-0 text-derma-600 transition-transform motion-safe:group-hover:translate-x-1 lg:block"
                  aria-hidden="true"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
