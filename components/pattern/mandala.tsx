import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import {
  PATTERN as C,
  archPath,
  beadPath,
  circlePath,
  diamondPath,
  petalPath,
  trianglePath,
  veinPath,
} from '@/lib/pattern-rings'
import './pattern.css'

interface Shape {
  d: string
  fill?: string
  stroke?: string
  width?: number
}
interface RingSpec {
  /** Outer radius, in units where the full mandala is 540. */
  r: number
  shapes: Shape[]
}

const FULL = 540

/**
 * Each ring is its own SVG so the browser can turn it on the GPU without
 * redrawing the pattern: that is what keeps this smooth on a budget phone.
 */
const VARIANTS = {
  // Arches and gold teeth.
  bloom: [
    { r: 540, shapes: [{ d: petalPath(424, 536, 30, 'all', { width: 0.9 }), fill: C.plum }] },
    {
      r: 436,
      shapes: [
        { d: circlePath(436), fill: C.plum },
        { d: archPath(330, 424, 34, 0), fill: C.purple },
        { d: archPath(330, 424, 34, 1), fill: C.mid },
        { d: archPath(330, 424, 34, 2), fill: C.lilac },
      ],
    },
    {
      r: 334,
      shapes: [
        { d: circlePath(332), fill: C.gold },
        { d: trianglePath(282, 332, 44), fill: C.plum },
        { d: circlePath(284), fill: C.plum },
        { d: petalPath(196, 278, 28, 'even'), fill: C.lilac },
        { d: petalPath(196, 278, 28, 'odd'), fill: C.mist },
        { d: veinPath(196, 278, 28), stroke: C.purple, width: 4 },
      ],
    },
    {
      r: 198,
      shapes: [
        { d: circlePath(197), fill: C.purple },
        { d: diamondPath(156, 190, 26, 'even'), fill: C.gold },
        { d: diamondPath(156, 190, 26, 'odd'), fill: C.ivory },
        { d: circlePath(152), fill: C.ivory },
      ],
    },
  ],
  // Beads and an ivory leaf band.
  garland: [
    { r: 540, shapes: [{ d: petalPath(424, 536, 30, 'all', { width: 0.9 }), fill: C.plum }] },
    {
      r: 436,
      shapes: [
        { d: circlePath(436), fill: C.plum },
        { d: trianglePath(376, 430, 52, 'even'), fill: C.lilac },
        { d: trianglePath(376, 430, 52, 'odd'), fill: C.mid },
        { d: beadPath(354, 40, 7), fill: C.gold },
      ],
    },
    {
      r: 334,
      shapes: [
        { d: circlePath(334), fill: C.ivory },
        { d: petalPath(244, 328, 30, 'even'), fill: C.purple },
        { d: petalPath(244, 328, 30, 'odd'), fill: C.plum },
        { d: veinPath(244, 328, 30), stroke: C.gold, width: 4 },
      ],
    },
    {
      r: 244,
      shapes: [
        { d: circlePath(242), fill: C.plum },
        { d: archPath(166, 234, 22, 0), fill: C.gold },
        { d: archPath(166, 234, 22, 1), fill: C.plum },
        { d: archPath(166, 234, 22, 2), fill: C.ivory },
        { d: circlePath(170), fill: C.purple },
        { d: circlePath(152), fill: C.ivory },
      ],
    },
  ],
  // A slim frame around an open ivory disc, for a butterfly to land on.
  halo: [
    {
      r: 540,
      shapes: [
        { d: petalPath(436, 536, 32, 'even', { width: 0.95 }), fill: C.plum },
        { d: petalPath(436, 536, 32, 'odd', { width: 0.95 }), fill: C.purple },
        { d: veinPath(436, 536, 32), stroke: C.lilac, width: 4 },
      ],
    },
    {
      r: 448,
      shapes: [
        { d: circlePath(447), fill: C.plum },
        { d: trianglePath(394, 440, 48, 'even'), fill: C.gold },
        { d: trianglePath(394, 440, 48, 'odd'), fill: C.lilac },
      ],
    },
    {
      r: 396,
      shapes: [
        { d: circlePath(395), fill: C.purple },
        { d: diamondPath(356, 388, 40, 'even'), fill: C.gold },
        { d: diamondPath(356, 388, 40, 'odd'), fill: C.ivory },
        { d: circlePath(350), fill: C.ivory },
        { d: beadPath(330, 40, 4.5), fill: C.lilac },
      ],
    },
  ],
  // Quiet purples: sits behind the patterned butterfly.
  night: [
    {
      r: 540,
      shapes: [
        { d: petalPath(380, 536, 32, 'all', { width: 0.9 }), fill: C.plum },
        { d: beadPath(506, 32, 6, 'all', 0.5), fill: C.gold },
      ],
    },
    {
      r: 398,
      shapes: [
        { d: circlePath(396), fill: C.plum },
        { d: archPath(318, 388, 36, 0), fill: C.purple },
        { d: archPath(318, 388, 36, 1), fill: C.plum },
        { d: archPath(318, 388, 36, 2), fill: C.gold },
      ],
    },
    {
      r: 322,
      shapes: [
        { d: circlePath(320), fill: C.purple },
        { d: trianglePath(286, 316, 48), fill: C.plum },
        { d: circlePath(287), fill: C.plum },
        { d: petalPath(206, 280, 30, 'even'), fill: C.purple },
        { d: petalPath(206, 280, 30, 'odd'), fill: C.mid },
        { d: veinPath(206, 280, 30), stroke: C.lilac, width: 3.5 },
      ],
    },
    {
      r: 208,
      shapes: [
        { d: circlePath(206), fill: C.purple },
        { d: diamondPath(168, 200, 30, 'even'), fill: C.plum },
        { d: diamondPath(168, 200, 30, 'odd'), fill: C.lilac },
      ],
    },
  ],
} satisfies Record<string, RingSpec[]>

export type MandalaVariant = keyof typeof VARIANTS

export function Mandala({
  variant = 'bloom',
  className,
  still = false,
  children,
}: {
  variant?: MandalaVariant
  className?: string
  /** No turning, for places where the pattern should stay quiet. */
  still?: boolean
  /** Sits in the middle, on top of the rings. */
  children?: React.ReactNode
}) {
  return (
    <div className={cn('ds-mandala', still && 'ds-mandala-still', className)} aria-hidden="true">
      {VARIANTS[variant].map((ring, i) => {
        const inset = `${(50 - (ring.r / FULL) * 50).toFixed(3)}%`
        return (
          <div key={ring.r} className="ds-ring" style={{ '--i': i, inset } as CSSProperties}>
            <svg viewBox={`${-ring.r} ${-ring.r} ${ring.r * 2} ${ring.r * 2}`} className="ds-ring-turn">
              {ring.shapes.map((s: Shape, k) => (
                <path
                  key={k}
                  d={s.d}
                  fill={s.fill ?? 'none'}
                  stroke={s.stroke}
                  strokeWidth={s.width}
                  strokeLinecap="round"
                />
              ))}
            </svg>
          </div>
        )
      })}
      {children && <div className="ds-mandala-core">{children}</div>}
    </div>
  )
}

/** Row of half circles that finishes the lower edge of a patterned band. */
export function ScallopEdge({ color = '#ffffff', className }: { color?: string; className?: string }) {
  const id = `ds-scallop-${color.replace('#', '')}`
  return (
    <svg className={cn('absolute inset-x-0 h-2 w-full', className)} aria-hidden="true">
      <defs>
        <pattern id={id} width="16" height="8" patternUnits="userSpaceOnUse">
          <circle cx="8" cy="8" r="6.5" fill={color} />
        </pattern>
      </defs>
      <rect width="100%" height="8" fill={`url(#${id})`} />
    </svg>
  )
}
