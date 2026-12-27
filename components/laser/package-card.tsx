'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Clock, Tag } from 'lucide-react'
import { BodyFigure } from '@/components/laser/body-figure'
import { PACKAGE_ZONES, ZONES } from '@/components/laser/body-zones'
import type { Audience, packageDeals } from '@/components/laser/laser-prices'
import smoke from './smoke.module.css'

/** The areas a package lights up on the figure. */
function litAreas(name: string, audience: Audience) {
  const { zones = [], area } = PACKAGE_ZONES[name]
  return [
    ...zones.map((zone) => ({ path: ZONES[zone].area[audience], wash: !!ZONES[zone].wash?.includes(audience) })),
    ...(area ? [{ path: area[audience], wash: false }] : []),
  ]
}

const PUFFS: Array<CSSProperties & Record<`--${string}`, string>> = [
  { '--x': '-14%', '--turn': '0deg' },
  { '--x': '16%', '--turn': '150deg', animationDelay: '90ms' },
]

/**
 * A package on a figure standing in smoke. The smoke is the join between the
 * dark picture and the white label, and it clears off the figure when the
 * card first appears and whenever the visitor switches women and men.
 */
export function PackageCard({
  deal,
  audience,
  wide = false,
}: {
  deal: (typeof packageDeals)[number]
  audience: Audience
  /** The first card: picture beside the label instead of above it. */
  wide?: boolean
}) {
  const card = useRef<HTMLLIElement>(null)
  const [seen, setSeen] = useState(false)
  const [onScreen, setOnScreen] = useState(false)
  const { view, camera } = PACKAGE_ZONES[deal.name]
  const Detail = deal.time ? Clock : Tag

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      setOnScreen(entry.isIntersecting)
      if (entry.isIntersecting) setSeen(true)
    })
    if (card.current) observer.observe(card.current)
    return () => observer.disconnect()
  }, [])

  return (
    <li
      ref={card}
      className={`relative isolate flex overflow-hidden rounded-2xl bg-white text-gray-900 ${wide ? 'col-span-2' : 'flex-col'} ${onScreen ? '' : smoke.paused}`}
    >
      <span className={`relative block overflow-hidden bg-[#4A1458] ${wide ? 'w-1/2 shrink-0' : ''}`}>
        {seen && (
          <span className="pointer-events-none absolute inset-0" aria-hidden>
            <span className={`${smoke.wisps} opacity-50`} />
            <span className={`absolute opacity-50 ${wide ? 'inset-y-0 right-0 w-[62%]' : 'inset-x-0 bottom-0 h-[62%]'}`}>
              <span className={`${wide ? smoke.side : smoke.bed} ${smoke.far}`} />
            </span>
          </span>
        )}
        <BodyFigure
          audience={audience}
          view={view}
          camera={camera}
          lit={litAreas(deal.name, audience)}
          frame={{ w: 1000, h: wide ? 1090 : 940 }}
          title={`${deal.name} lit on a figure`}
          className="relative"
        />
        {seen && (
          <span className="pointer-events-none absolute inset-0" aria-hidden>
            <span className={`absolute ${wide ? 'inset-y-0 right-0 w-[36%]' : 'inset-x-0 bottom-0 h-[34%]'}`}>
              <span className={wide ? smoke.side : smoke.bed} />
            </span>
            <span key={audience}>
              {PUFFS.map((style, i) => (
                <span key={i} className={smoke.puff} style={style} />
              ))}
            </span>
          </span>
        )}
      </span>
      <span className={`relative flex flex-1 flex-col p-3.5 ${wide ? 'justify-end overflow-hidden' : ''}`}>
        {wide && seen && (
          <span className={`pointer-events-none absolute inset-0 -z-10 overflow-hidden ${smoke['from-right']}`} aria-hidden>
            <span className={smoke.tint} />
          </span>
        )}
        <span className={`text-balance font-semibold leading-snug ${wide ? 'text-lg' : 'text-[13px]'}`}>{deal.name}</span>
        <span className="flex items-center gap-1 text-[11px] text-gray-600">
          <Detail className="size-3 shrink-0 text-[#7B2D8E]" aria-hidden />
          {deal.time ?? 'Promo price'}
        </span>
        <span
          className={`pt-2 font-bold leading-none tabular-nums text-[#7B2D8E] ${wide ? 'text-[22px]' : 'mt-auto text-base'}`}
        >
          &#8358;{deal[audience]}
        </span>
      </span>
    </li>
  )
}
