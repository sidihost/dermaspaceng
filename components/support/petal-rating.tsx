'use client'

import { useState } from 'react'

/**
 * Rating as the Dermaspace lotus: five petals, and the flower opens as far as
 * the visit deserves. Real radio buttons sit underneath, so arrow keys and
 * screen readers work as they do on any one-to-five scale.
 */
export const RATING_WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'] as const

const PETAL = 'M150 152C108 118 107 62 150 16C193 62 192 118 150 152Z'
const ANGLES = [-72, -36, 0, 36, 72]
// Outer pair first, so the middle petal lies on top as it does in the logo.
const DRAW_ORDER = [1, 5, 2, 4, 3]
const NUMBER_AT = 88

export function PetalFlower({
  value,
  numbers = false,
  tone = 'plum',
  focused = 0,
  onPick,
  onHover,
  className = '',
}: {
  value: number
  numbers?: boolean
  tone?: 'plum' | 'white'
  focused?: number
  onPick?: (n: number) => void
  onHover?: (n: number) => void
  className?: string
}) {
  const ink =
    tone === 'plum'
      ? { on: '#7B2D8E', off: '#FFFFFF', edge: '#C79BDB', gap: '#F7F1FA', onText: '#FFFFFF', offText: '#7B2D8E', water: '#7B2D8E' }
      : { on: '#FFFFFF', off: '#7B2D8E', edge: '#B98ACB', gap: '#7B2D8E', onText: '#7B2D8E', offText: '#FFFFFF', water: '#FFFFFF' }
  return (
    <svg aria-hidden="true" viewBox="0 10 300 186" fill="none" className={className} onMouseLeave={() => onHover?.(0)}>
      {DRAW_ORDER.map((n) => {
        const angle = ANGLES[n - 1]
        const on = n <= value
        const rad = (angle * Math.PI) / 180
        return (
          <g
            key={n}
            onClick={() => onPick?.(n)}
            onMouseEnter={() => onHover?.(n)}
            className={onPick ? 'cursor-pointer' : undefined}
          >
            <path
              d={PETAL}
              transform={`rotate(${angle} 150 152)`}
              fill={on ? ink.on : ink.off}
              stroke={focused === n ? '#4A1458' : on ? ink.gap : ink.edge}
              strokeWidth={focused === n ? 4 : on ? 3 : 2}
              className="transition-[fill] duration-200 motion-reduce:transition-none"
            />
            {numbers && (
              <text
                x={150 + NUMBER_AT * Math.sin(rad)}
                y={152 - NUMBER_AT * Math.cos(rad)}
                dy="0.35em"
                textAnchor="middle"
                fontSize="19"
                fontWeight="600"
                fill={on ? ink.onText : ink.offText}
              >
                {n}
              </text>
            )}
          </g>
        )
      })}
      <path d="M96 184H204M124 192.5H176" stroke={ink.water} strokeWidth="3.4" strokeLinecap="round" />
    </svg>
  )
}

export function PetalRating({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const [hovered, setHovered] = useState(0)
  const [focused, setFocused] = useState(0)
  const shown = hovered || value
  return (
    <fieldset className="mx-auto w-full max-w-[290px] select-none">
      <legend className="sr-only">Rate the help you received, from 1 to 5</legend>
      <div className="relative">
        {[1, 2, 3, 4, 5].map((n) => (
          <input
            key={n}
            type="radio"
            name="ticket-rating"
            value={n}
            checked={value === n}
            aria-label={`${n} out of 5, ${RATING_WORDS[n]}`}
            onChange={() => onChange(n)}
            onFocus={(e) => setFocused(e.currentTarget.matches(':focus-visible') ? n : 0)}
            onBlur={() => setFocused(0)}
            className="sr-only"
          />
        ))}
        <PetalFlower value={shown} numbers focused={focused} onPick={onChange} onHover={setHovered} className="block w-full" />
      </div>
      <div aria-hidden="true" className="mt-1.5 grid min-h-6 grid-cols-[1fr_auto_1fr] items-center text-xs text-gray-600">
        <span className={shown ? 'invisible' : ''}>Poor</span>
        <span className="text-sm font-semibold text-[#7B2D8E]">{shown ? RATING_WORDS[shown] : 'Tap a petal'}</span>
        <span className={`text-right ${shown ? 'invisible' : ''}`}>Excellent</span>
      </div>
    </fieldset>
  )
}
