'use client'

import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { ArrowUpRight } from 'lucide-react'
import { BodyFigure } from '@/components/laser/body-figure'
import { PACKAGE_ZONES, ZONES } from '@/components/laser/body-zones'
import type { Audience, packageDeals } from '@/components/laser/laser-prices'
import styles from './cards.module.css'

export function PackageCard({ deal, audience, wide = false, side = 'left' }: {
  deal: (typeof packageDeals)[number]
  audience: Audience
  wide?: boolean
  side?: 'left' | 'right'
}) {
  const card = useRef<HTMLLIElement>(null)
  const { view, camera, zones = [], area } = PACKAGE_ZONES[deal.name]
  useEffect(() => {
    const node = card.current
    if (!node || wide || !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      node.animate([
        { transform: `perspective(900px) rotateY(${side === 'left' ? 58 : -58}deg)` },
        { transform: 'perspective(900px) rotateY(0deg)' },
      ], { duration: 1100, easing: 'cubic-bezier(.2,.7,.2,1)' })
      observer.disconnect()
    }, { threshold: 0.15 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [side, wide])
  return (
    <li ref={card} className={`${styles.package} ${wide ? styles.full : styles[side]}`}>
      <Link href="/booking" className={`${styles.link} ${wide ? styles.fullLink : styles.wingLink}`}
        aria-label={`Book ${deal.name}, ₦${deal[audience]}, ${audience}`}>
        <span className={styles.figure}>
          <BodyFigure staticPicture audience={audience} view={view} camera={camera}
            lit={[...zones.map((zone) => ({ path: ZONES[zone].area[audience], wash: !!ZONES[zone].wash?.includes(audience) })),
              ...(area ? [{ path: area[audience], wash: false }] : [])]}
            frame={{ w: 1000, h: wide ? 1090 : 1100 }}
            title={`${deal.name} lit on a figure`} />
        </span>
        <span className={styles.label}>
          <span className={styles.name}>{deal.name}</span>
          <span className={styles.detail}>{deal.time ?? 'Promo price'}</span>
          <span className={styles.price}>₦{deal[audience]}</span>
          <span className={styles.book}>Book <ArrowUpRight size={14} aria-hidden /></span>
        </span>
      </Link>
    </li>
  )
}
