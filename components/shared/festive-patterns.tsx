/**
 * Flat festive patterns for the Christmas and New Year surfaces: hero
 * slides, story slides, the celebration popup, dashboard cards and the
 * locked page.
 *
 * Rules (owner's): brand palette only (#7B2D8E, #5A1D6A, #3E104B, #9B4DB0,
 * #D8B4FE, #E9D5FF, #F5ECF8, #FFFFFF), zero gradients, zero shadows, no
 * Sparkles/Zap shapes and no four-point stars. Every SVG is drawn at 1:1
 * pixel scale (fixed width/height, centred) so the pattern keeps the same
 * size on a 360px phone and a 1440px desktop; the parent clips it.
 * Motion reuses the existing `.christmas-sway-*` / `.christmas-twinkle`
 * classes, which are switched off under prefers-reduced-motion.
 */

import {
  buildCrystalLattice,
  buildDotRing,
  buildDotsPath,
  buildEvergreenPath,
  buildFishScale,
  buildForest,
  buildHillPath,
  buildHillRidge,
  buildScallopValance,
  buildStreamer,
  scallopJoins,
  type HillSpec,
} from '@/lib/festive-patterns'

const WIDE = 2400

const centred = 'pointer-events-none absolute left-1/2 -translate-x-1/2 max-w-none'

/* ------------------------------------------------------------------ */
/* Christmas: harlequin snow-crystal lattice                           */
/* ------------------------------------------------------------------ */

const LATTICE = buildCrystalLattice(WIDE, 1600, 56, 4.5)
const LATTICE_DOTS = buildDotsPath(LATTICE.dots, 1.6)

export function CrystalLattice({
  className = '',
  lineColor = '#E9D5FF',
  lineOpacity = 0.1,
  crystalColor = '#E9D5FF',
  crystalOpacity = 0.3,
}: {
  className?: string
  lineColor?: string
  lineOpacity?: number
  crystalColor?: string
  crystalOpacity?: number
}) {
  return (
    <svg
      aria-hidden="true"
      width={WIDE}
      height={1600}
      viewBox={`0 0 ${WIDE} 1600`}
      fill="none"
      className={`${centred} top-0 ${className}`}
    >
      <path d={LATTICE.lines} stroke={lineColor} strokeOpacity={lineOpacity} strokeWidth="1" />
      <path
        d={LATTICE.crystals}
        stroke={crystalColor}
        strokeOpacity={crystalOpacity}
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <path d={LATTICE_DOTS} fill={crystalColor} fillOpacity={crystalOpacity} />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* Christmas: two-tone scalloped valance with pearls (top edge)        */
/* ------------------------------------------------------------------ */

export function ScallopValance({
  className = '',
  radius = 11,
  outer = '#5A1D6A',
  inner = '#9B4DB0',
  pearl = '#F5ECF8',
}: {
  className?: string
  radius?: number
  outer?: string
  inner?: string
  pearl?: string
}) {
  const depth = 4
  const height = depth + radius + 4
  const outerPath = buildScallopValance(WIDE, depth, radius)
  const joins = scallopJoins(WIDE, depth, radius)
  const innerR = radius * 0.55
  const innerPath = joins
    .slice(0, -1)
    .map((j) => {
      const cx = j.x + radius
      return `M${cx - innerR} ${depth}A${innerR} ${innerR} 0 0 0 ${cx + innerR} ${depth}Z`
    })
    .join('')
  return (
    <svg
      aria-hidden="true"
      width={WIDE}
      height={height}
      viewBox={`0 0 ${WIDE} ${height}`}
      className={`${centred} top-0 ${className}`}
    >
      <path d={outerPath} fill={outer} />
      <path d={innerPath} fill={inner} />
      <path d={buildDotsPath(joins.map((j) => ({ x: j.x, y: j.y + 1.5 })), 2.2)} fill={pearl} />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* Christmas: snowy hills with an evergreen forest (bottom edge)       */
/* ------------------------------------------------------------------ */

const FOREST_TONES = ['#3E104B', '#9B4DB0', '#5A1D6A'] as const

export function SnowyForestHills({
  className = '',
  height = 72,
  treeHeight = 22,
}: {
  className?: string
  height?: number
  treeHeight?: number
}) {
  const back: HillSpec = { base: height * 0.48, amplitude: height * 0.1, wavelength: 520, phase: 0.6 }
  const front: HillSpec = { base: height * 0.74, amplitude: height * 0.08, wavelength: 380, phase: 2.1 }
  const trees = buildForest(WIDE, back, 44, treeHeight)
  const frontTrees = buildForest(WIDE, front, 150, treeHeight * 0.8)
  return (
    <svg
      aria-hidden="true"
      width={WIDE}
      height={height}
      viewBox={`0 0 ${WIDE} ${height}`}
      className={`${centred} bottom-0 ${className}`}
    >
      {trees.map((t, i) => (
        <path key={`b${i}`} d={buildEvergreenPath(t)} fill={FOREST_TONES[t.tone]} />
      ))}
      <path d={buildHillPath(WIDE, height, back)} fill="#5A1D6A" />
      <path d={buildHillRidge(WIDE, back)} stroke="#D8B4FE" strokeOpacity="0.55" strokeWidth="1.2" fill="none" />
      {frontTrees.map((t, i) => (
        <path key={`f${i}`} d={buildEvergreenPath(t)} fill="#F5ECF8" />
      ))}
      <path d={buildHillPath(WIDE, height, front)} fill="#3E104B" />
      <path d={buildHillRidge(WIDE, front)} stroke="#F5ECF8" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* Christmas: swagged garland with hanging baubles (top edge)          */
/* ------------------------------------------------------------------ */

const SWAG = 160

function GarlandBauble({ kind, x, y, animated, delay }: { kind: number; x: number; y: number; animated: boolean; delay: number }) {
  const sway = animated ? (kind % 2 === 0 ? 'christmas-sway-a' : 'christmas-sway-b') : undefined
  const style = animated ? { animationDelay: `${delay}s` } : undefined
  const top = 0
  if (kind === 0) {
    return (
      <g className={sway} style={style}>
        <line x1={x} y1={top} x2={x} y2={y - 14} stroke="#E9D5FF" strokeWidth="1.1" />
        <rect x={x - 5} y={y - 16} width="10" height="5" rx="1.8" fill="#E9D5FF" />
        <circle cx={x} cy={y} r="12" fill="#F5ECF8" />
        <path d={`M${x - 12} ${y - 1.5}H${x + 12}`} stroke="#9B4DB0" strokeWidth="1.4" />
        <path d={`M${x - 11} ${y + 4}H${x + 11}`} stroke="#D8B4FE" strokeWidth="1.1" />
        <circle cx={x - 4} cy={y - 5} r="1.9" fill="#FFFFFF" />
      </g>
    )
  }
  if (kind === 1) {
    return (
      <g className={sway} style={style}>
        <line x1={x} y1={top} x2={x} y2={y - 14} stroke="#E9D5FF" strokeWidth="1.1" />
        <rect x={x - 4.5} y={y - 16} width="9" height="4.5" rx="1.6" fill="#E9D5FF" />
        <circle cx={x} cy={y} r="13" fill="#5A1D6A" stroke="#E9D5FF" strokeWidth="1.2" />
        <g stroke="#F5ECF8" strokeWidth="1.3" strokeLinecap="round">
          <line x1={x} y1={y - 8} x2={x} y2={y + 8} />
          <line x1={x - 6.9} y1={y - 4} x2={x + 6.9} y2={y + 4} />
          <line x1={x + 6.9} y1={y - 4} x2={x - 6.9} y2={y + 4} />
        </g>
      </g>
    )
  }
  if (kind === 2) {
    return (
      <g className={sway} style={style}>
        <line x1={x} y1={top} x2={x} y2={y - 16} stroke="#E9D5FF" strokeWidth="1.1" />
        <rect x={x - 3.5} y={y - 17} width="7" height="4" rx="1.2" fill="#FFFFFF" />
        <path
          d={`M${x} ${y - 13}C${x + 11} ${y - 6},${x + 13} ${y + 6},${x} ${y + 18}C${x - 13} ${y + 6},${x - 11} ${y - 6},${x} ${y - 13}Z`}
          fill="#9B4DB0"
          stroke="#E9D5FF"
          strokeWidth="1.1"
        />
        <path d={`M${x - 9} ${y + 1}H${x + 9}`} stroke="#F5ECF8" strokeWidth="1.2" />
        <circle cx={x} cy={y + 1} r="2.4" fill="#FFFFFF" />
      </g>
    )
  }
  return (
    <g className={sway} style={style}>
      <line x1={x} y1={top} x2={x} y2={y - 12} stroke="#E9D5FF" strokeWidth="1.1" />
      <path d={`M${x} ${y - 12}L${x + 8} ${y}L${x} ${y + 14}L${x - 8} ${y}Z`} fill="#F5ECF8" stroke="#D8B4FE" strokeWidth="1" />
      <path d={`M${x} ${y - 12}V${y + 14}`} stroke="#9B4DB0" strokeWidth="1" />
      <circle cx={x} cy={y} r="2" fill="#7B2D8E" />
    </g>
  )
}

/**
 * Evergreen swags across the top edge with leaves, pearl berries and a
 * bauble hanging from every dip. Bauble drops cycle through three lengths.
 */
export function BaubleGarland({
  className = '',
  height = 120,
  animated = true,
}: {
  className?: string
  height?: number
  animated?: boolean
}) {
  const count = Math.ceil(WIDE / SWAG)
  const drops = [58, 92, 72, 104]
  const swagPath = Array.from({ length: count }, (_, i) => {
    const x = i * SWAG
    return `${i === 0 ? `M${x} 10` : ''}Q${x + SWAG / 2} 52 ${x + SWAG} 10`
  }).join('')
  const swagBack = Array.from({ length: count }, (_, i) => {
    const x = i * SWAG
    return `${i === 0 ? `M${x} 6` : ''}Q${x + SWAG / 2} 40 ${x + SWAG} 6`
  }).join('')
  const leaves: Array<{ x: number; y: number; a: number; tone: string }> = []
  for (let i = 0; i < count; i += 1) {
    for (let k = 1; k <= 5; k += 1) {
      const t = k / 6
      const x = i * SWAG + t * SWAG
      const y = (1 - t) * (1 - t) * 10 + 2 * (1 - t) * t * 52 + t * t * 10
      leaves.push({ x, y, a: k % 2 === 0 ? 24 : -18, tone: k % 2 === 0 ? '#5A1D6A' : '#9B4DB0' })
    }
  }
  return (
    <svg
      aria-hidden="true"
      width={WIDE}
      height={height}
      viewBox={`0 0 ${WIDE} ${height}`}
      fill="none"
      className={`${centred} top-0 ${className}`}
    >
      <path d={swagBack} stroke="#5A1D6A" strokeWidth="1.6" />
      <path d={swagPath} stroke="#D8B4FE" strokeWidth="2" />
      {leaves.map((l, i) => (
        <ellipse key={i} cx={l.x} cy={l.y} rx="7" ry="3" transform={`rotate(${l.a} ${l.x} ${l.y})`} fill={l.tone} />
      ))}
      {Array.from({ length: count }, (_, i) => {
        const x = i * SWAG + SWAG / 2
        const drop = Math.min(drops[i % drops.length], height - 22)
        return <GarlandBauble key={i} kind={i % 4} x={x} y={drop} animated={animated} delay={(i % 5) * 0.4} />
      })}
      {Array.from({ length: count + 1 }, (_, i) => (
        <g key={`bow${i}`}>
          <path d={`M${i * SWAG} 10C${i * SWAG - 12} 0,${i * SWAG - 14} 18,${i * SWAG} 10Z`} fill="#F5ECF8" />
          <path d={`M${i * SWAG} 10C${i * SWAG + 12} 0,${i * SWAG + 14} 18,${i * SWAG} 10Z`} fill="#E9D5FF" />
          <circle cx={i * SWAG} cy="10" r="3.2" fill="#5A1D6A" />
        </g>
      ))}
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* New Year: art-deco fish-scale lattice                               */
/* ------------------------------------------------------------------ */

const FISH_SCALE = buildFishScale(WIDE, 1600, 24)

export function DecoScaleLattice({
  className = '',
  color = '#E9D5FF',
  opacity = 0.12,
}: {
  className?: string
  color?: string
  opacity?: number
}) {
  return (
    <svg
      aria-hidden="true"
      width={WIDE}
      height={1600}
      viewBox={`0 0 ${WIDE} 1600`}
      fill="none"
      className={`${centred} top-0 ${className}`}
    >
      <path d={FISH_SCALE} stroke={color} strokeOpacity={opacity} strokeWidth="1.2" />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* New Year: pearl-ring fireworks and streamers (top edge)             */
/* ------------------------------------------------------------------ */

const BURSTS: Array<{ x: number; y: number; r: number; tone: string }> = [
  { x: 1060, y: 62, r: 30, tone: '#F5ECF8' },
  { x: 1200, y: 34, r: 20, tone: '#D8B4FE' },
  { x: 1330, y: 70, r: 36, tone: '#E9D5FF' },
  { x: 900, y: 48, r: 22, tone: '#D8B4FE' },
  { x: 1500, y: 40, r: 24, tone: '#F5ECF8' },
  { x: 760, y: 76, r: 32, tone: '#E9D5FF' },
  { x: 1650, y: 82, r: 30, tone: '#D8B4FE' },
  { x: 610, y: 36, r: 22, tone: '#F5ECF8' },
  { x: 1800, y: 46, r: 22, tone: '#E9D5FF' },
]

export function FireworkStreamers({
  className = '',
  height = 120,
  animated = true,
}: {
  className?: string
  height?: number
  animated?: boolean
}) {
  const streamers = [
    { x: 980, len: 80, amp: 7, tone: '#9B4DB0' },
    { x: 1130, len: 62, amp: 6, tone: '#F5ECF8' },
    { x: 1270, len: 92, amp: 8, tone: '#D8B4FE' },
    { x: 1420, len: 70, amp: 6, tone: '#9B4DB0' },
    { x: 830, len: 96, amp: 7, tone: '#F5ECF8' },
    { x: 1570, len: 88, amp: 7, tone: '#D8B4FE' },
    { x: 690, len: 64, amp: 6, tone: '#D8B4FE' },
    { x: 1720, len: 60, amp: 6, tone: '#F5ECF8' },
  ]
  return (
    <svg
      aria-hidden="true"
      width={WIDE}
      height={height}
      viewBox={`0 0 ${WIDE} ${height}`}
      fill="none"
      className={`${centred} top-0 ${className}`}
    >
      {streamers.map((s, i) => (
        <path
          key={`s${i}`}
          d={buildStreamer(s.x, 0, Math.min(s.len, height - 6), s.amp, 3)}
          stroke={s.tone}
          strokeWidth="2.4"
          strokeLinecap="round"
          className={animated ? (i % 2 ? 'christmas-sway-a' : 'christmas-sway-b') : undefined}
        />
      ))}
      {BURSTS.map((b, i) => (
        <g key={`b${i}`} className={animated ? 'christmas-twinkle' : undefined} style={animated ? { animationDelay: `${(i % 4) * 0.6}s` } : undefined}>
          <path d={buildDotsPath(buildDotRing(b.x, b.y, b.r, 14), 2.1)} fill={b.tone} />
          <path d={buildDotsPath(buildDotRing(b.x, b.y, b.r * 0.58, 9), 1.6)} fill={b.tone} fillOpacity="0.7" />
          <circle cx={b.x} cy={b.y} r="2.6" fill="#FFFFFF" />
        </g>
      ))}
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* New Year: night skyline with lit windows (bottom edge)              */
/* ------------------------------------------------------------------ */

const SKYLINE_HEIGHTS = [0.55, 0.8, 0.42, 0.95, 0.62, 0.74, 0.48, 1, 0.58, 0.7, 0.4, 0.86]
const SKYLINE_WIDTHS = [34, 26, 40, 30, 22, 36, 28, 32, 38, 24, 30, 28]

export function NewYearSkyline({ className = '', height = 72 }: { className?: string; height?: number }) {
  const blocks: Array<{ x: number; w: number; h: number; tone: string }> = []
  let x = 0
  let i = 0
  while (x < WIDE) {
    const w = SKYLINE_WIDTHS[i % SKYLINE_WIDTHS.length]
    const h = Math.round((height - 16) * SKYLINE_HEIGHTS[i % SKYLINE_HEIGHTS.length])
    blocks.push({ x, w, h, tone: i % 2 === 0 ? '#3E104B' : '#5A1D6A' })
    x += w + 4
    i += 1
  }
  let lit = ''
  let dim = ''
  blocks.forEach((b, bi) => {
    for (let wy = height - b.h + 8; wy < height - 10; wy += 10) {
      for (let wx = b.x + 6; wx < b.x + b.w - 5; wx += 8) {
        const k = Math.round(wx) + wy + bi
        if (k % 3 === 0) continue
        const rect = `M${wx} ${wy}h3.4v4h-3.4Z`
        if (k % 5 === 0) lit += rect
        else dim += rect
      }
    }
  })
  return (
    <svg
      aria-hidden="true"
      width={WIDE}
      height={height}
      viewBox={`0 0 ${WIDE} ${height}`}
      className={`${centred} bottom-0 ${className}`}
    >
      {blocks.map((b, bi) => (
        <rect key={bi} x={b.x} y={height - b.h} width={b.w} height={b.h} rx="2" fill={b.tone} />
      ))}
      <path d={dim} fill="#D8B4FE" fillOpacity="0.55" />
      <path d={lit} fill="#F5ECF8" />
      <rect x="0" y={height - 6} width={WIDE} height="6" fill="#3E104B" />
      <path d={`M0 ${height - 6}H${WIDE}`} stroke="#E9D5FF" strokeOpacity="0.6" strokeWidth="1" />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* Small pearl-ring firework for narrow panels and cards               */
/* ------------------------------------------------------------------ */

/** Pearl-ring firework drawn inside an existing SVG. */
export function PearlBurstShape({
  cx,
  cy,
  r,
  tone = '#F5ECF8',
  animated = true,
  delay = 0,
}: {
  cx: number
  cy: number
  r: number
  tone?: string
  animated?: boolean
  delay?: number
}) {
  return (
    <g
      className={animated ? 'christmas-twinkle' : undefined}
      style={animated && delay ? { animationDelay: `${delay}s` } : undefined}
    >
      <path d={buildDotsPath(buildDotRing(cx, cy, r, 14), r * 0.106)} fill={tone} />
      <path d={buildDotsPath(buildDotRing(cx, cy, r * 0.6, 9), r * 0.08)} fill={tone} fillOpacity="0.7" />
      <circle cx={cx} cy={cy} r={r * 0.14} fill="#FFFFFF" />
    </g>
  )
}

export function PearlBurst({
  className = 'w-10 h-10',
  tone = '#F5ECF8',
  animated = true,
}: {
  className?: string
  tone?: string
  animated?: boolean
}) {
  return (
    <svg aria-hidden="true" viewBox="0 0 40 40" className={className}>
      <PearlBurstShape cx={20} cy={20} r={16} tone={tone} animated={animated} />
    </svg>
  )
}

/* ------------------------------------------------------------------ */
/* Full-screen festive backdrop (story slides, locked page)            */
/* ------------------------------------------------------------------ */

/**
 * Pattern field + top frieze + bottom frieze for a purple full-screen
 * surface. Christmas: snow-crystal lattice, bauble garland, snowy forest.
 * New Year: deco fish-scale lattice, pearl fireworks with streamers and a
 * night skyline. Renders nothing for other occasions.
 */
export function FestiveBackdrop({ occasion }: { occasion: string }) {
  if (occasion === 'christmas') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <CrystalLattice lineOpacity={0.08} crystalOpacity={0.24} />
        {/* Garland starts under the story header so it never crosses the controls */}
        <div className="absolute inset-x-0 top-[66px] h-[124px] overflow-hidden">
          <BaubleGarland height={124} />
        </div>
        {/* Forest on a solid plum band that keeps the bottom hint text readable */}
        <div className="absolute inset-x-0 bottom-[40px] h-[92px] overflow-hidden">
          <SnowyForestHills height={92} treeHeight={26} />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-[40px] bg-[#3E104B]" />
      </div>
    )
  }
  if (occasion === 'new-year') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <DecoScaleLattice opacity={0.1} />
        <div className="absolute inset-x-0 top-[66px] h-[124px] overflow-hidden">
          <FireworkStreamers height={124} />
        </div>
        <div className="absolute inset-x-0 bottom-[40px] h-[92px] overflow-hidden">
          <NewYearSkyline height={92} />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-[40px] bg-[#3E104B]" />
      </div>
    )
  }
  return null
}
