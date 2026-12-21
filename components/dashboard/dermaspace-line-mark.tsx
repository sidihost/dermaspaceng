/*
 * Dermaspace moon and butterfly, redrawn as 1px line art for the
 * member dashboard (member card, Derma AI panel, empty states).
 *
 * Strict Dermaspace visual language:
 *   - Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac (#FAF6FB),
 *     flat white surfaces and 1px hairline borders.
 *   - ZERO gradients, ZERO shadows, ZERO Sparkles or Zap icons.
 *   - Strokes only, no fills, so the mark reads as an engraving on any
 *     flat surface. Colour comes from `currentColor`.
 */

import { cn } from '@/lib/utils'

export function DermaspaceLineMark({
  className,
  strokeWidth = 1,
}: {
  className?: string
  strokeWidth?: number
}) {
  return (
    <svg
      viewBox="0 0 120 120"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      vectorEffect="non-scaling-stroke"
      className={cn('block', className)}
      aria-hidden="true"
    >
      {/* Crescent moon: outer and inner arc, open to the upper right */}
      <path d="M58 6 A54 54 0 1 0 114 84" vectorEffect="non-scaling-stroke" />
      <path d="M58 6 C 30 16 14 40 16 66 C 18 94 44 112 72 110 C 92 108 108 98 114 84" vectorEffect="non-scaling-stroke" />
      {/* Butterfly: upper left wing, upper right wing, lower wing */}
      <path d="M62 66 C 50 58 40 40 46 28 C 52 18 64 26 66 40 C 67 48 66 58 62 66 Z" vectorEffect="non-scaling-stroke" />
      <path d="M64 64 C 68 48 80 30 96 28 C 106 28 104 42 94 52 C 86 60 76 64 64 64 Z" vectorEffect="non-scaling-stroke" />
      <path d="M63 68 C 74 66 88 68 92 78 C 94 88 82 90 74 84 C 68 80 64 74 63 68 Z" vectorEffect="non-scaling-stroke" />
      {/* Antenna curl */}
      <path d="M84 62 C 90 60 92 66 88 68 C 85 69 84 66 86 65" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}
