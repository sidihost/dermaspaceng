'use client'

/**
 * ChristmasHeroIllustration
 * ---------------------------------------------------------------
 * The Christmas slide of the homepage hero: a deep plum arched window
 * holding a hand-built winter wreath, with gifts, a serum bottle and
 * candles on a plinth below it and snow drifting inside the arch.
 *
 * Strict Dermaspace visual language:
 *   • Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac (#FAF6FB)
 *     plus the lilac tints the hero already uses (#9B4DB0, #D8B4FE,
 *     #E9D5FF, #F5ECF8) and white. Flat fills and 1px hairlines only.
 *   • ZERO gradients, ZERO shadows, ZERO Sparkles or Zap icons
 *     (no four-point star shapes either).
 *
 * Motion: CSS only (transform and opacity), no per-frame React state.
 * When `active` is false (slide hidden, hero off screen or tab hidden)
 * every animation is paused in place via `data-paused`, so nothing
 * jumps when it resumes. prefers-reduced-motion stops it entirely
 * (see the Christmas block in app/globals.css).
 */

import type { CSSProperties } from 'react'
import { useMemo } from 'react'
import {
  generateArchSnow,
  generateWreathLeaves,
  type WreathLeafSpec,
} from '@/lib/christmas-hero-math'

interface ChristmasHeroIllustrationProps {
  active?: boolean
  /** Fades the artwork out (the 3D centrepiece has taken over); the slide's purple stays. */
  artHidden?: boolean
}

const PLUM = '#5A1D6A'
const PURPLE = '#7B2D8E'
const ORCHID = '#9B4DB0'
const MAUVE = '#D8B4FE'
const LILAC = '#E9D5FF'
const MIST = '#F5ECF8'
const WHITE = '#FFFFFF'

const LEAF_FILL: Record<WreathLeafSpec['tone'], string> = {
  back: PURPLE,
  mid: ORCHID,
  front: LILAC,
}

/** A hand-built wreath: three rings of leaves, berry clusters and a bow. */
function Wreath({
  cx,
  cy,
  r,
  leafScale = 1,
  bow = true,
}: {
  cx: number
  cy: number
  r: number
  leafScale?: number
  bow?: boolean
}) {
  const leaves = useMemo(() => generateWreathLeaves(cx, cy, r, leafScale), [cx, cy, r, leafScale])
  const berries = [20, 92, 160, 232, 304].map((deg) => {
    const a = (deg * Math.PI) / 180
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) }
  })
  const s = leafScale
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} stroke={MAUVE} strokeOpacity="0.55" strokeWidth={1} />
      {leaves.map((leaf, i) => (
        <ellipse
          key={i}
          cx={leaf.x}
          cy={leaf.y}
          rx={leaf.rx}
          ry={leaf.ry}
          transform={`rotate(${leaf.rotate} ${leaf.x} ${leaf.y})`}
          fill={LEAF_FILL[leaf.tone]}
        />
      ))}
      {berries.map((b, i) => (
        <g key={i}>
          <circle cx={b.x - 3 * s} cy={b.y} r={2.6 * s} fill={WHITE} />
          <circle cx={b.x + 2.4 * s} cy={b.y - 2.6 * s} r={2.2 * s} fill={MIST} />
          <circle cx={b.x + 1.6 * s} cy={b.y + 3 * s} r={1.8 * s} fill={WHITE} />
        </g>
      ))}
      {bow ? (
        <g>
          {/* Ribbon tails */}
          <path
            d={`M${cx} ${cy + r} l${-10 * s} ${30 * s} l${5 * s} ${-2 * s} l${3 * s} ${5 * s} Z`}
            fill={MIST}
          />
          <path
            d={`M${cx} ${cy + r} l${10 * s} ${30 * s} l${-5 * s} ${-2 * s} l${-3 * s} ${5 * s} Z`}
            fill={LILAC}
          />
          {/* Loops */}
          <path
            d={`M${cx} ${cy + r} C${cx - 10 * s} ${cy + r - 16 * s}, ${cx - 26 * s} ${cy + r - 12 * s}, ${cx - 22 * s} ${cy + r} C${cx - 20 * s} ${cy + r + 8 * s}, ${cx - 8 * s} ${cy + r + 6 * s}, ${cx} ${cy + r} Z`}
            fill={WHITE}
          />
          <path
            d={`M${cx} ${cy + r} C${cx + 10 * s} ${cy + r - 16 * s}, ${cx + 26 * s} ${cy + r - 12 * s}, ${cx + 22 * s} ${cy + r} C${cx + 20 * s} ${cy + r + 8 * s}, ${cx + 8 * s} ${cy + r + 6 * s}, ${cx} ${cy + r} Z`}
            fill={MIST}
          />
          <rect
            x={cx - 4.5 * s}
            y={cy + r - 4.5 * s}
            width={9 * s}
            height={9 * s}
            rx={2.5 * s}
            fill={PURPLE}
            stroke={WHITE}
            strokeWidth={1}
          />
        </g>
      ) : null}
    </g>
  )
}

/** A bauble on a string, hung from the top edge. */
function Bauble({
  x,
  top,
  len,
  r,
  body,
  band,
  sway,
  delay,
}: {
  x: number
  top: number
  len: number
  r: number
  body: string
  band: string
  sway: 'a' | 'b'
  delay?: string
}) {
  return (
    <g
      className={sway === 'a' ? 'christmas-sway-a' : 'christmas-sway-b'}
      style={delay ? { animationDelay: delay } : undefined}
    >
      <line x1={x} y1={top} x2={x} y2={top + len} stroke={LILAC} strokeOpacity="0.8" strokeWidth={1} />
      <rect x={x - r * 0.28} y={top + len - 1} width={r * 0.56} height={r * 0.32} rx={1.5} fill={MAUVE} />
      <circle cx={x} cy={top + len + r * 0.3 + r} r={r} fill={body} stroke={band === WHITE ? MAUVE : 'none'} strokeWidth={1} />
      <path
        d={`M${x - r} ${top + len + r * 1.3} H${x + r}`}
        stroke={band}
        strokeWidth={Math.max(1.5, r * 0.16)}
      />
      <circle cx={x} cy={top + len + r * 1.3} r={r * 0.18} fill={band} />
    </g>
  )
}

export function ChristmasHeroIllustration({
  active = true,
  artHidden = false,
}: ChristmasHeroIllustrationProps) {
  const snow = useMemo(() => generateArchSnow(16, 20261225), [])

  return (
    <div
      data-testid="christmas-hero-illustration"
      data-paused={active ? undefined : 'true'}
      aria-hidden="true"
      className="christmas-scene relative h-full w-full select-none overflow-hidden bg-[#7B2D8E]"
    >
      {/* Faint snow field across the whole slide, kept to the right of the copy on small screens */}
      <svg
        className="absolute inset-0 h-full w-full"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        fill="none"
      >
        {[
          [8, 12], [22, 6], [36, 88], [47, 4], [58, 92], [64, 14],
          [3, 52], [92, 8], [97, 46], [52, 58], [28, 96], [70, 96],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={0.22} fill={WHITE} fillOpacity={i % 3 === 0 ? 0.5 : 0.28} />
        ))}
      </svg>

      {/* Desktop and tablet: the arched window tableau */}
      <div
        className={`pointer-events-none absolute inset-y-0 right-[4%] hidden items-end justify-end pb-[74px] transition-opacity duration-700 md:flex lg:right-[7%] xl:right-[9%] ${
          artHidden ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <svg viewBox="0 0 480 426" className="block h-full w-auto" fill="none">
          <defs>
            <clipPath id="xmas-arch-clip">
              <path d="M70 410 V220 A170 170 0 0 1 410 220 V410 Z" />
            </clipPath>
          </defs>

          {/* Hairline outer frame */}
          <path
            d="M54 410 V220 A186 186 0 0 1 426 220 V410"
            stroke={MAUVE}
            strokeOpacity="0.55"
            strokeWidth={1}
          />
          {/* The window */}
          <path d="M70 410 V220 A170 170 0 0 1 410 220 V410 Z" fill={PLUM} />

          {/* Snow inside the window */}
          <g clipPath="url(#xmas-arch-clip)">
            {snow.map((flake, i) => (
              <circle
                key={i}
                className="christmas-arch-snow"
                cx={flake.x}
                cy={flake.y}
                r={flake.r}
                fill={WHITE}
                fillOpacity={flake.opacity}
                style={
                  {
                    animationDuration: `${flake.durationSec}s`,
                    animationDelay: `${flake.delaySec}s`,
                    '--snow-drift': `${flake.drift}px`,
                  } as CSSProperties
                }
              />
            ))}
          </g>

          {/* Wreath on a ribbon from the crown of the arch */}
          <g className="christmas-sway-b">
            <line x1={240} y1={50} x2={240} y2={98} stroke={LILAC} strokeWidth={1.25} />
            <Wreath cx={240} cy={176} r={76} />
          </g>

          {/* Window sill */}
          <rect x={40} y={400} width={400} height={10} rx={2} fill={MIST} />
          <line x1={40} y1={418} x2={440} y2={418} stroke={MAUVE} strokeOpacity="0.55" strokeWidth={1} />

          {/* Serum bottle */}
          <g>
            <rect x={112} y={346} width={34} height={54} rx={8} fill={MIST} />
            <rect x={118} y={360} width={22} height={24} rx={3} fill={WHITE} stroke={MAUVE} strokeWidth={1} />
            <line x1={123} y1={369} x2={135} y2={369} stroke={PURPLE} strokeWidth={1.8} strokeLinecap="round" />
            <line x1={125} y1={375} x2={133} y2={375} stroke={ORCHID} strokeWidth={1.2} strokeLinecap="round" />
            <rect x={121} y={336} width={16} height={10} rx={2.5} fill={ORCHID} />
            <rect x={125} y={322} width={8} height={15} rx={4} fill={LILAC} />
          </g>

          {/* Signature gift box */}
          <g>
            <rect x={160} y={318} width={92} height={82} rx={3} fill={WHITE} />
            <rect x={230} y={318} width={22} height={82} fill={MIST} />
            <rect x={155} y={304} width={102} height={18} rx={3} fill={MIST} />
            <rect x={230} y={304} width={27} height={18} fill={LILAC} />
            <rect x={198} y={304} width={16} height={96} fill={PURPLE} />
            <rect x={160} y={350} width={92} height={13} fill={PURPLE} />
            <path d="M206 304 C188 280, 170 290, 190 304 Z" fill={PURPLE} />
            <path d="M206 304 C224 280, 242 290, 222 304 Z" fill={ORCHID} />
            <circle cx={206} cy={302} r={5.5} fill={PLUM} stroke={WHITE} strokeWidth={1} />
          </g>

          {/* Small gift */}
          <g>
            <rect x={262} y={352} width={52} height={48} rx={3} fill={MAUVE} />
            <rect x={258} y={344} width={60} height={12} rx={2.5} fill={LILAC} />
            <rect x={282} y={344} width={11} height={56} fill={PLUM} />
            <path d="M287.5 344 C278 332, 268 338, 280 344 Z" fill={PLUM} />
            <path d="M287.5 344 C297 332, 307 338, 295 344 Z" fill={PURPLE} />
          </g>

          {/* Candles */}
          <g>
            <rect x={328} y={330} width={26} height={70} rx={4} fill={MIST} />
            <rect x={328} y={346} width={26} height={4} fill={MAUVE} />
            <line x1={341} y1={322} x2={341} y2={330} stroke={PLUM} strokeWidth={1.6} />
            <path
              className="christmas-flame-flicker"
              d="M341 300 C348 311, 348 321, 341 323 C334 321, 334 311, 341 300 Z"
              fill={WHITE}
            />
            <rect x={360} y={360} width={22} height={40} rx={4} fill={LILAC} />
            <line x1={371} y1={353} x2={371} y2={360} stroke={PLUM} strokeWidth={1.4} />
            <path
              className="christmas-flame-flicker"
              style={{ animationDelay: '0.9s' }}
              d="M371 335 C377 344, 377 352, 371 354 C365 352, 365 344, 371 335 Z"
              fill={MIST}
            />
          </g>

          {/* Baubles hung outside the window, on the brand purple */}
          <Bauble x={22} top={0} len={118} r={17} body={MIST} band={PURPLE} sway="a" />
          <Bauble x={462} top={0} len={62} r={13} body={PLUM} band={LILAC} sway="b" delay="0.7s" />
          <Bauble x={448} top={0} len={168} r={9} body={WHITE} band={ORCHID} sway="a" delay="1.4s" />
        </svg>
      </div>

      {/* Mobile: ornaments across the top right, a small window bottom right beside the buttons */}
      <div
        className={`pointer-events-none absolute inset-0 bottom-[74px] overflow-hidden transition-opacity duration-700 md:hidden ${
          artHidden ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <svg viewBox="0 0 180 64" className="absolute right-0 top-0 block h-auto w-[180px]" fill="none">
          <path d="M0 6 C50 22, 120 22, 180 4" stroke={LILAC} strokeOpacity="0.7" strokeWidth={1} />
          {[18, 44, 70, 96, 122, 148, 172].map((x, i) => {
            const y = 6 + Math.sin((x / 180) * Math.PI) * 13
            return (
              <ellipse
                key={x}
                cx={x}
                cy={y}
                rx={6}
                ry={2.6}
                transform={`rotate(${i % 2 ? 24 : -24} ${x} ${y})`}
                fill={i % 3 === 0 ? LILAC : i % 3 === 1 ? ORCHID : PLUM}
              />
            )
          })}
          <Bauble x={58} top={17} len={12} r={8} body={MIST} band={PURPLE} sway="a" />
          <Bauble x={112} top={18} len={20} r={6} body={PLUM} band={LILAC} sway="b" delay="0.6s" />
          <Bauble x={158} top={12} len={8} r={9} body={WHITE} band={ORCHID} sway="a" delay="1.2s" />
        </svg>

        <svg viewBox="0 0 150 128" className="absolute bottom-1 right-3 block h-auto w-[132px]" fill="none">
          <path d="M8 120 V70 A67 67 0 0 1 142 70 V120" stroke={MAUVE} strokeOpacity="0.55" strokeWidth={1} />
          <path d="M16 120 V72 A59 59 0 0 1 134 72 V120 Z" fill={PLUM} />
          <g className="christmas-sway-b">
            <line x1={75} y1={13} x2={75} y2={30} stroke={LILAC} strokeWidth={1} />
            <Wreath cx={75} cy={55} r={25} leafScale={0.4} />
          </g>
          <rect x={2} y={116} width={146} height={5} rx={1.5} fill={MIST} />
          <line x1={2} y1={126} x2={148} y2={126} stroke={MAUVE} strokeOpacity="0.55" strokeWidth={1} />
          <g>
            <rect x={34} y={94} width={34} height={22} rx={2} fill={WHITE} />
            <rect x={32} y={89} width={38} height={7} rx={1.5} fill={MIST} />
            <rect x={48} y={89} width={6} height={27} fill={PURPLE} />
          </g>
          <g>
            <rect x={84} y={98} width={12} height={18} rx={2} fill={MIST} />
            <path className="christmas-flame-flicker" d="M90 87 C93 92, 93 96, 90 97 C87 96, 87 92, 90 87 Z" fill={WHITE} />
            <rect x={100} y={104} width={16} height={12} rx={2} fill={MAUVE} />
            <rect x={106} y={104} width={4} height={12} fill={PLUM} />
          </g>
        </svg>
      </div>
    </div>
  )
}

export default ChristmasHeroIllustration
