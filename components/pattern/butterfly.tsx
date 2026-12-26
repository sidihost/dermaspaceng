'use client'

import { useId } from 'react'
import { cn } from '@/lib/utils'
import {
  PATTERN as C,
  beadPath,
  circlePath,
  diamondPath,
  petalPath,
  trianglePath,
  veinPath,
} from '@/lib/pattern-rings'
import './pattern.css'

const UPPER =
  'M-6 -30C-40 -150 -130 -262 -262 -286C-352 -302 -392 -244 -372 -164C-352 -84 -262 -6 -120 14C-70 20 -26 12 -6 6Z'
const LOWER =
  'M-6 10C-60 16 -150 22 -214 66C-272 108 -276 182 -226 216C-196 236 -168 224 -152 250C-138 276 -104 280 -82 246C-44 188 -14 96 -6 40Z'

const UPPER_BANDS: Array<[string, string]> = [
  [circlePath(560), C.plum],
  [beadPath(452, 40, 8, 'even'), C.gold],
  [beadPath(452, 40, 8, 'odd'), C.ivory],
  [petalPath(338, 434, 34, 'even'), C.gold],
  [petalPath(338, 434, 34, 'odd'), C.ivory],
  [circlePath(334), C.gold],
  [trianglePath(286, 334, 44), C.plum],
  [circlePath(286), C.ivory],
  [petalPath(196, 284, 26, 'even'), C.purple],
  [petalPath(196, 284, 26, 'odd'), C.lilac],
  [circlePath(196), C.plum],
  [diamondPath(150, 192, 24, 'even'), C.gold],
  [diamondPath(150, 192, 24, 'odd'), C.ivory],
  [circlePath(148), C.lilac],
  [petalPath(40, 146, 18, 'even'), C.plum],
  [petalPath(40, 146, 18, 'odd'), C.purple],
  [circlePath(40), C.gold],
]
const LOWER_BANDS: Array<[string, string]> = [
  [circlePath(420), C.plum],
  [petalPath(212, 300, 24, 'even'), C.lilac],
  [petalPath(212, 300, 24, 'odd'), C.gold],
  [circlePath(208), C.ivory],
  [trianglePath(168, 208, 36), C.purple],
  [circlePath(168), C.gold],
  [petalPath(84, 166, 22, 'even'), C.plum],
  [petalPath(84, 166, 22, 'odd'), C.purple],
  [circlePath(84), C.ivory],
  [petalPath(20, 82, 14, 'even'), C.purple],
  [petalPath(20, 82, 14, 'odd'), C.plum],
]

function Eye({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={C.plum} />
      <circle r={r * 0.8} fill={C.ivory} />
      <path d={petalPath(0, r * 0.76, 8, 'even', { width: 0.8 })} fill={C.purple} />
      <path d={petalPath(0, r * 0.76, 8, 'odd', { width: 0.8 })} fill={C.gold} />
      <circle r={r * 0.2} fill={C.plum} />
    </g>
  )
}

function Wing({ id }: { id: string }) {
  const part = (
    key: string,
    outline: string,
    bands: Array<[string, string]>,
    dy: number,
    extra: React.ReactNode,
  ) => (
    <>
      <clipPath id={`${id}-${key}`}>
        <path d={outline} />
      </clipPath>
      <path d={outline} fill={C.plum} stroke={C.plum} strokeWidth="44" strokeLinejoin="round" />
      <path d={outline} fill={C.ivory} stroke={C.gold} strokeWidth="24" strokeLinejoin="round" />
      <g clipPath={`url(#${id}-${key})`}>
        <g transform={`translate(-6 ${dy})`}>
          {bands.map(([d, fill], i) => (
            <path key={i} d={d} fill={fill} />
          ))}
          {key === 'u' && (
            <path d={veinPath(196, 284, 26)} stroke={C.ivory} strokeWidth="4.5" strokeLinecap="round" />
          )}
        </g>
        {extra}
      </g>
      <path d={outline} fill="none" stroke={C.plum} strokeWidth="7" strokeLinejoin="round" />
    </>
  )
  return (
    <svg viewBox="-420 -330 420 640" className="ds-wing-art">
      {part('l', LOWER, LOWER_BANDS, 20, <Eye x={-196} y={150} r={40} />)}
      {part('u', UPPER, UPPER_BANDS, -6, <Eye x={-292} y={-206} r={56} />)}
    </svg>
  )
}

const ANTENNA = 'M-6 -72C-18 -140 -50 -176 -84 -184C-104 -188 -112 -168 -96 -162'

/**
 * idle: slow flutter. shy: wings fold while a password is typed.
 * busy: quick flutter while a sign-in is on its way.
 */
export type ButterflyMood = 'idle' | 'shy' | 'busy'

/** The patterned Dermaspace butterfly. Wings are separate layers, so they flap on the GPU. */
export function Butterfly({ mood = 'idle', className }: { mood?: ButterflyMood; className?: string }) {
  const id = `bf${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  return (
    <div className={cn('ds-butterfly', className)} data-mood={mood} aria-hidden="true">
      <div className="ds-wing-side">
        <div className="ds-wing-fold">
          <div className="ds-wing-flap">
            <Wing id={`${id}a`} />
          </div>
        </div>
      </div>
      <div className="ds-wing-side ds-wing-side-right">
        <div className="ds-wing-fold">
          <div className="ds-wing-flap">
            <Wing id={`${id}b`} />
          </div>
        </div>
      </div>
      <svg viewBox="-420 -330 840 640" className="ds-butterfly-body">
        {[1, -1].map((side) => (
          <g key={side} transform={`scale(${side} 1)`} fill="none" strokeLinecap="round">
            <path d={ANTENNA} stroke={C.plum} strokeWidth="17" />
            <path d={ANTENNA} stroke={C.gold} strokeWidth="7" />
          </g>
        ))}
        <path
          d="M0 -76C16 -76 20 -56 17 -40C24 -10 20 90 0 170C-20 90 -24 -10 -17 -40C-20 -56 -16 -76 0 -76Z"
          fill={C.plum}
          stroke={C.gold}
          strokeWidth="7"
        />
        {(
          [
            [-52, 8],
            [-18, 9],
            [12, 9],
            [42, 8],
            [70, 7],
            [95, 5],
          ] as const
        ).map(([cy, r], i) => (
          <circle key={cy} cy={cy} r={r} fill={i % 2 ? C.ivory : C.gold} />
        ))}
      </svg>
    </div>
  )
}
