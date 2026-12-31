'use client'

import { useState } from 'react'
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

const FOCUS = 'outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-derma-600'

/**
 * One row of tall treatment photos. On a wide screen the first is open and the
 * others open as you point at them; on a phone they are swiped.
 */
export function TreatmentShowcase({
  headingId, heading, intro, action, listLabel, items, leadLabel, className = '', children,
}: TreatmentShowcaseProps) {
  const [open, setOpen] = useState(0)
  if (items.length === 0) return null

  return (
    <section aria-labelledby={headingId} className={`relative overflow-hidden bg-white py-9 text-gray-900 lg:py-14 ${className}`}>
      <BrandButterfly className="pointer-events-none absolute -right-8 top-3 size-36 text-derma-50 lg:-right-10 lg:top-4 lg:size-72" />
      <div className="relative mx-auto max-w-7xl px-4 lg:px-8">
        {children}
        <div className="lg:flex lg:items-end lg:justify-between lg:gap-10">
          <div>
            <h2 id={headingId} className="font-serif text-[1.9rem] font-medium leading-tight tracking-[-0.01em] lg:text-[2.75rem]">
              {heading}
            </h2>
            <div className="mt-1.5 max-w-2xl text-[15px] leading-relaxed text-gray-600">{intro}</div>
          </div>
          <ActionLink action={action} className="hidden lg:inline-flex" />
        </div>

        <ul
          aria-label={listLabel}
          onMouseLeave={() => setOpen(0)}
          className="-mx-4 mt-5 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 py-1 [scrollbar-width:none] lg:mx-0 lg:mt-7 lg:h-[360px] lg:overflow-visible lg:p-0 [&::-webkit-scrollbar]:hidden"
        >
          {items.map((item, i) => {
            const isOpen = i === open
            return (
              <li
                key={item.id}
                onMouseEnter={() => setOpen(i)}
                onFocus={() => setOpen(i)}
                className={`h-[310px] w-[72vw] max-w-[290px] flex-shrink-0 snap-start transition-[flex-grow] duration-500 ease-[cubic-bezier(0.3,0.8,0.2,1)] motion-reduce:transition-none lg:h-full lg:w-0 lg:min-w-0 lg:max-w-none lg:flex-shrink lg:basis-0 ${isOpen ? 'lg:grow-[2.2] xl:grow-[2.7]' : 'lg:grow'} ${i === 5 ? 'lg:max-xl:hidden' : ''}`}
              >
                <Link href={item.href} className={`relative block h-full overflow-hidden rounded-[4.5rem_1.5rem_1.5rem_1.5rem] bg-derma-100 ${FOCUS}`}>
                  <Image
                    src={item.image}
                    alt=""
                    fill
                    quality={90}
                    sizes="(max-width: 1023px) 290px, 480px"
                    className="object-cover"
                    style={{ objectPosition: item.position ?? '50% 30%' }}
                  />
                  <span className="absolute inset-x-2 bottom-2 flex items-end gap-3 rounded-2xl bg-white p-3.5 text-gray-900 lg:px-2.5 lg:py-3">
                    <span className="min-w-0 flex-1">
                      {i === 0 && leadLabel && (
                        <span className={`mb-0.5 block text-[13px] font-semibold text-derma-600 ${isOpen ? '' : 'lg:hidden'}`}>{leadLabel}</span>
                      )}
                      <span className={`block text-balance font-semibold leading-snug ${isOpen ? 'text-[17px] lg:text-xl' : 'hyphens-auto text-[17px] [overflow-wrap:anywhere] lg:text-[13px]'}`}>
                        {item.title}
                      </span>
                      <span className={isOpen ? 'hero-words block' : 'block lg:hidden'}>
                        <span className="mt-0.5 block text-[13px] leading-snug text-gray-700">{item.note}</span>
                        {item.detail && <span className="mt-1 block text-[13px] font-semibold tabular-nums">{item.detail}</span>}
                      </span>
                    </span>
                    <span className={`flex size-10 flex-shrink-0 items-center justify-center rounded-full bg-derma-600 text-white ${isOpen ? '' : 'lg:hidden'}`}>
                      <ArrowRight className="size-[18px]" aria-hidden="true" />
                    </span>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>

        <ActionLink action={action} className="mt-3 inline-flex lg:hidden" />
      </div>
    </section>
  )
}

function ActionLink({ action, className }: { action: TreatmentShowcaseProps['action']; className: string }) {
  return (
    <Link
      href={action.href}
      className={`min-h-11 flex-shrink-0 items-center gap-2 text-[15px] font-semibold text-derma-700 underline decoration-derma-300 underline-offset-[6px] hover:decoration-derma-700 ${FOCUS} ${className}`}
    >
      {action.label}
      <ArrowRight className="size-4" aria-hidden="true" />
    </Link>
  )
}
