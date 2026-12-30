'use client'

import type { CSSProperties } from 'react'
import { useMemo } from 'react'
import { generateFestiveSnowflakes } from '@/lib/christmas-hero-math'
import { buildScallopTier, hangLights } from '@/lib/hero-slider'

interface ChristmasHeroIllustrationProps {
  active?: boolean
}

/** The tree's skirts, top to bottom: half width above, half width below, y above, y below, scallops. */
const TIERS = [
  buildScallopTier(3, 30, -350, -290, 4),
  buildScallopTier(16, 52, -304, -240, 5),
  buildScallopTier(32, 74, -256, -188, 6),
  buildScallopTier(50, 98, -206, -134, 7),
  buildScallopTier(70, 124, -154, -78, 8),
  buildScallopTier(92, 152, -100, -18, 9),
]
const TIER_TONES = [
  ['#FFFFFF', '#E9D5FF'],
  ['#D8B4FE', '#9B4DB0'],
] as const
const BAUBLE_TONES = ['#7B2D8E', '#FFFFFF', '#40144D']

/** Light strings from the tip of the tree up to the edge of the slide. */
const STRINGS = [
  hangLights({ x: 0, y: -372 }, { x: -430, y: -480 }, 58, 17),
  hangLights({ x: 0, y: -372 }, { x: -250, y: -480 }, 40, 11),
  hangLights({ x: 0, y: -372 }, { x: 250, y: -480 }, 40, 11),
  hangLights({ x: 0, y: -372 }, { x: 430, y: -480 }, 58, 17),
  hangLights({ x: 0, y: -372 }, { x: 760, y: -470 }, 96, 28),
]
const CORNER_STRINGS = [
  hangLights({ x: 0, y: -6 }, { x: 150, y: 62 }, 26, 9),
  hangLights({ x: 52, y: -6 }, { x: 150, y: 24 }, 18, 6),
]

/** Pines on the far hill: x, foot, height. */
const PINES: Array<[number, number, number]> = [
  [-292, 6, 52], [-258, 2, 74], [-222, 0, 46], [214, 0, 60], [250, 4, 84], [288, 8, 54], [330, 10, 70],
  [470, 14, 56], [530, 14, 40], [590, 14, 62], [-1010, 12, 56], [-1060, 12, 40],
]

function LightString({
  string,
  active,
  offset = 0,
}: {
  string: ReturnType<typeof hangLights>
  active: boolean
  offset?: number
}) {
  return (
    <g>
      <path d={string.d} fill="none" stroke="#D8B4FE" strokeOpacity="0.7" strokeWidth="1.2" />
      {string.lights.map((light, i) => (
        <circle
          key={i}
          cx={light.x}
          cy={light.y}
          r={i % 2 ? 3 : 4}
          fill={i % 3 === 1 ? '#D8B4FE' : '#FFFFFF'}
          className={active ? 'christmas-twinkle' : undefined}
          style={{ animationDelay: `${((offset + i * 5) % 12) * -0.25}s` }}
        />
      ))}
    </g>
  )
}

/** Six-arm snow crystal. */
function Crystal({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path
        d="M12 2V22M3.3 7L20.7 17M20.7 7L3.3 17M9.5 5L12 7.5L14.5 5M9.5 19L12 16.5L14.5 19"
        stroke="#E9D5FF"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** The butterfly from the Dermaspace mark, resting on the tip of the tree. */
function TreeButterfly() {
  const wings = (
    <>
      <path d="M1.5 -2C4 -16 16 -26 27 -25C29 -13 20 -1 5 2Z" fill="#FFFFFF" />
      <path d="M3 3C12 0 20 3 22 10C16 18 6 15 1.5 6Z" fill="#D8B4FE" />
      <path d="M1 -8C3 -14 5 -17 9 -19" fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeLinecap="round" />
    </>
  )
  return (
    <g transform="translate(0 -366)">
      <circle cy="-4" r="38" fill="none" stroke="#E9D5FF" strokeOpacity="0.7" strokeWidth="1.2" />
      {wings}
      <g transform="scale(-1 1)">{wings}</g>
      <path d="M0 -9V14" stroke="#40144D" strokeWidth="3.4" strokeLinecap="round" />
    </g>
  )
}

function Gifts() {
  return (
    <g>
      {/* Tall white box, plum ribbon */}
      <path d="M-176 -58h62v66h-62z" fill="#FFFFFF" />
      <path d="M-132 -58h18v66h-18z" fill="#E9D5FF" />
      <path d="M-181 -70h72v14h-72z" fill="#E9D5FF" />
      <path d="M-154 -70h12V8h-12z" fill="#7B2D8E" />
      <path d="M-148 -70C-172 -96 -184 -78 -148 -70C-124 -96 -112 -78 -148 -70Z" fill="none" stroke="#7B2D8E" strokeWidth="5" strokeLinejoin="round" />
      {/* Low plum box */}
      <path d="M-122 -26h50V12h-50z" fill="#7B2D8E" />
      <path d="M-126 -34h58v10h-58z" fill="#9B4DB0" />
      <path d="M-102 -34h10v46h-10z" fill="#F5ECF8" />
      {/* Round box with a lid */}
      <path d="M74 -32h64V4c0 7-64 7-64 0z" fill="#9B4DB0" />
      <path d="M70 -44h72v13h-72z" fill="#D8B4FE" />
      <path d="M101 -44h10V9h-10z" fill="#FFFFFF" />
      <path d="M106 -45C88 -66 76 -52 106 -45C124 -66 136 -52 106 -45Z" fill="none" stroke="#FFFFFF" strokeWidth="4.4" strokeLinejoin="round" />
    </g>
  )
}

/** Arched lantern with a candle. */
function Lantern({ active }: { active: boolean }) {
  return (
    <g transform="translate(172 8)">
      <path d="M-20 0V-44a20 20 0 0 1 40 0V0z" fill="#5A3A64" />
      <path d="M-14 -6V-43a14 14 0 0 1 28 0V-6z" fill="#7B2D8E" />
      <path d="M-6 -6v-16h12v16z" fill="#F5ECF8" />
      <path
        d="M0 -40C5 -33 5 -27 0 -24C-5 -27 -5 -33 0 -40Z"
        fill="#FFFFFF"
        className={active ? 'christmas-flame-flicker' : undefined}
      />
      <circle cy="-69" r="5" fill="none" stroke="#5A3A64" strokeWidth="2.6" />
    </g>
  )
}

/** The whole scene, drawn around the foot of the tree (0,0), so CSS can stand it anywhere. */
function ChristmasNight({ active }: { active: boolean }) {
  return (
    <svg width="2" height="2" viewBox="0 0 2 2" className="block overflow-visible">
      <defs>
        <clipPath id="hero-tree-shade">
          <rect x="0" y="-420" width="220" height="440" />
        </clipPath>
      </defs>

      {/* Rings of plum light behind the tree */}
      <g className={active ? 'hero-dawn' : undefined}>
        <circle cy="-160" r="330" fill="#8B6496" />
        <circle cy="-160" r="238" fill="#9F78AA" />
        <circle cy="-160" r="284" fill="none" stroke="#D8B4FE" strokeOpacity="0.35" strokeWidth="1" />
      </g>

      <g className="hidden lg:block">
        {STRINGS.map((string, i) => (
          <LightString key={i} string={string} active={active} offset={i * 3} />
        ))}
      </g>

      {/* Hills and pines */}
      <path d="M-3000 14C-1400 -4 -700 18 -420 10C-240 4 -120 -14 60 -12C260 -10 420 16 700 12C1300 4 2000 12 3000 8V300H-3000Z" fill="#B794C1" />
      {PINES.map(([x, foot, h], i) => (
        <path
          key={i}
          d={`M${x} ${foot - h}l${h * 0.2} ${h * 0.36}h${-h * 0.09}l${h * 0.19} ${h * 0.36}h${-h * 0.1}l${h * 0.14} ${h * 0.28}h${-h * 0.68}l${h * 0.14} ${-h * 0.28}h${-h * 0.1}l${h * 0.19} ${-h * 0.36}h${-h * 0.09}z`}
          fill={i % 3 === 1 ? '#5A3A64' : '#6B4775'}
        />
      ))}
      <path d="M-3000 24C-1200 14 -760 28 -460 20C-260 14 -160 -2 0 -2C180 -2 300 18 560 22C1000 28 1600 14 3000 22V300H-3000Z" fill="#E9D5FF" />
      <ellipse cx="0" cy="13" rx="196" ry="8" fill="#D8B4FE" />

      {/* Tree: scalloped skirts with pearls, light over orchid */}
      <path d="M-13 -30h26v42h-26z" fill="#40144D" />
      {[...TIERS].reverse().map((tier, r) => {
        const index = TIERS.length - 1 - r
        const [light, shade] = TIER_TONES[index % 2]
        return (
          <g key={index} className={active ? 'hero-tier-in' : undefined} style={{ animationDelay: `${120 + index * 90}ms` }}>
            <path d={tier.d} fill={light} />
            <path d={tier.d} fill={shade} clipPath="url(#hero-tree-shade)" />
            {tier.garland.map((p, i) => (
              <circle
                key={i}
                cx={p.x}
                cy={p.y}
                r="2.7"
                fill={index % 2 ? '#FFFFFF' : '#7B2D8E'}
                className={active ? 'christmas-twinkle' : undefined}
                style={{ animationDelay: `${((index * 3 + i * 5) % 12) * -0.25}s` }}
              />
            ))}
            {tier.joins.map((p, i) => (
              <g key={i}>
                <path d={`M${p.x} ${p.y}v7`} stroke="#F5ECF8" strokeWidth="1.4" />
                <circle cx={p.x} cy={p.y + 12} r="5.6" fill={BAUBLE_TONES[(i + index) % 3]} stroke="#D8B4FE" strokeWidth="1" />
              </g>
            ))}
          </g>
        )
      })}
      <TreeButterfly />
      <Gifts />
      <Lantern active={active} />
    </svg>
  )
}

/**
 * Christmas slide: a tree of scalloped skirts and pearls with the Dermaspace
 * butterfly on its tip, under strings of light on a snowy dusk. Soft
 * flat plum only: no gradient, no shadow. Motion runs only while the slide shows and is
 * off under reduced motion.
 */
export function ChristmasHeroIllustration({ active = true }: ChristmasHeroIllustrationProps) {
  const snowflakes = useMemo(() => generateFestiveSnowflakes(8, 20261225), [])

  return (
    <div
      data-testid="christmas-hero-illustration"
      aria-hidden="true"
      className="absolute inset-x-0 top-0 bottom-[73px] overflow-hidden bg-[#7A5484] select-none"
    >
      <svg viewBox="0 0 150 90" className="lg:hidden absolute right-0 top-0 w-[64px] min-[380px]:w-[128px] sm:w-[190px] h-auto overflow-visible">
        {CORNER_STRINGS.map((string, i) => (
          <LightString key={i} string={string} active={active} offset={i * 4} />
        ))}
      </svg>

      <div className="absolute bottom-[24px] left-[calc(100%-98px)] scale-[0.5] sm:bottom-[16px] sm:left-[calc(100%-104px)] sm:scale-[0.58] md:left-[calc(100%-140px)] md:scale-[0.8] lg:bottom-[34px] lg:left-[calc(max(0px,50%-640px)+min(960px,100%-250px))] lg:scale-[1.06] lg:[@media(min-height:840px)]:scale-[1.1] lg:[@media(min-height:900px)]:scale-[1.24]">
        <ChristmasNight active={active} />
      </div>

      {snowflakes.map((flake, i) => (
        <span
          key={i}
          style={
            {
              left: `${flake.xPercent}%`,
              top: `${flake.topOffsetPercent}%`,
              '--flake-dur': `${flake.durationSec}s`,
              '--flake-delay': `${flake.delaySec}s`,
              '--flake-drift': `${flake.driftPx}px`,
            } as CSSProperties
          }
          className={`absolute block ${active ? 'christmas-flake-fall' : 'opacity-0'}`}
        >
          {flake.variant === 'crystal' ? (
            <Crystal size={flake.sizePx} />
          ) : (
            <span className="block rounded-full bg-[#E9D5FF]" style={{ width: flake.sizePx, height: flake.sizePx }} />
          )}
        </span>
      ))}
    </div>
  )
}

export default ChristmasHeroIllustration
