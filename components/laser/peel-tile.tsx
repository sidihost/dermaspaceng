'use client'

import { useEffect, useRef } from 'react'
import type { LaserIcon } from '@/components/laser/laser-icons'
import styles from './cards.module.css'

function Words({ name, price, icon: Icon }: { name: string; price: string; icon: LaserIcon }) {
  return (
    <span className={styles.peelContent}>
      <span className={styles.peelTop}>
        <Icon className="size-8" strokeWidth={1.5} aria-hidden />
        {name}
      </span>
      <span className={styles.peelPrice}>&#8358;{price}</span>
    </span>
  )
}

/** A peel price. Plum fills half the tile for a half area, all of it otherwise. */
export function PeelTile(props: { name: string; price: string; icon: LaserIcon }) {
  const fill = useRef<HTMLSpanElement>(null)
  const half = props.name.startsWith('Half')
  useEffect(() => {
    const node = fill.current
    if (!node || !('IntersectionObserver' in window) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return
      node.animate(
        [{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: half ? 'inset(50% 0 0 0)' : 'inset(0 0 0 0)' }],
        { duration: 900, easing: 'cubic-bezier(.2,.7,.2,1)' },
      )
      observer.disconnect()
    }, { threshold: 0.4 })
    observer.observe(node.parentElement ?? node)
    return () => observer.disconnect()
  }, [half])
  return (
    <li className={styles.peel}>
      <Words {...props} />
      <span ref={fill} className={`${styles.peelFill} ${half ? styles.half : ''}`} aria-hidden="true">
        <Words {...props} />
      </span>
    </li>
  )
}
