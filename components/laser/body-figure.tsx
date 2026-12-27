'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { FIGURE_PICTURES, unlit } from '@/components/laser/laser-pictures'
import type { Camera, View } from '@/components/laser/body-zones'
import type { Audience } from '@/components/laser/laser-prices'
import styles from './laser.module.css'

export type LitArea = { path: string; wash: boolean }

/**
 * A person in plum. The lit areas show in full colour, as if the laser's
 * light were on them. Pictures load only once the figure is near the screen.
 */
export function BodyFigure({
  audience,
  view,
  camera,
  lit,
  frame,
  title,
  targets = [],
  onPick,
  className = '',
  staticPicture = false,
}: {
  audience: Audience
  view: View
  camera: Camera
  lit: LitArea[]
  /** Width and height of the picture's window. */
  frame: { w: number; h: number }
  title: string
  targets?: Array<{ name: string; path: string }>
  onPick?: (name: string) => void
  className?: string
  /** Package photographs remain visible even without hydration. */
  staticPicture?: boolean
}) {
  const id = useId()
  const svg = useRef<SVGSVGElement>(null)
  const [near, setNear] = useState(staticPicture)
  const src = FIGURE_PICTURES[audience][view]
  const key = src + lit.map((l) => l.path).join('')

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setNear(true)
          observer.disconnect()
        }
      },
      { rootMargin: '700px' },
    )
    if (svg.current) observer.observe(svg.current)
    return () => observer.disconnect()
  }, [])

  const picture = { width: 1024, height: 1536 }
  return (
    <svg ref={svg} viewBox={`0 0 ${frame.w} ${frame.h}`} role="img" aria-label={title} className={`block w-full ${className}`}>
      {near && (
        <g
          className={styles.camera}
          style={{
            transform: `translate(${frame.w / 2 - camera.x * camera.zoom}px, ${frame.h / 2 - camera.y * camera.zoom}px) scale(${camera.zoom})`,
          }}
        >
          <defs>
            <clipPath id={`${id}lit`}>
              {lit.map((l) => (
                <path key={l.path} d={l.path} />
              ))}
            </clipPath>
            <mask id={`${id}body`} style={{ maskType: 'alpha' }}>
              <image href={src} {...picture} />
            </mask>
          </defs>
          <image href={unlit(src)} {...picture} />
          <g key={key} className={styles.lit}>
            <image href={src} {...picture} clipPath={`url(#${id}lit)`} />
            {lit.some((l) => l.wash) && (
              <g mask={`url(#${id}body)`}>
                {lit.map((l) => l.wash && <path key={l.path} d={l.path} fill="#EBDCF2" fillOpacity={0.72} />)}
              </g>
            )}
          </g>
          {targets.map((t) => (
            <path key={t.name} d={t.path} fill="transparent" className="cursor-pointer" onClick={() => onPick?.(t.name)} />
          ))}
        </g>
      )}
    </svg>
  )
}
