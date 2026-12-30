'use client'

import { buildFirework, getDigitPath } from '@/lib/hero-slider'

interface NewYearHeroIllustrationProps {
  /** The year being welcomed, written in the sky in lights */
  year: number
  active?: boolean
}

const DECK_HALF = 3000
const CABLES = Array.from({ length: 12 }, (_, i) => {
  const reach = 46 + i * 21
  const mastY = -(218 + i * 7.2)
  return { reach, mastY: Number(mastY.toFixed(1)) }
})
const PIERS = [-900, -780, -660, -540, -420, -300, 300, 420, 540, 660, 780, 900, 1020]

/** Skyline towers behind the bridge: x, width, height, windows across, tone. */
const TOWERS: Array<[number, number, number, number, 'near' | 'far']> = [
  [-292, 34, 66, 3, 'far'],
  [-252, 26, 104, 2, 'near'],
  [-220, 44, 58, 4, 'far'],
  [-170, 30, 128, 3, 'near'],
  [-134, 40, 84, 4, 'far'],
  [-88, 28, 54, 2, 'near'],
  [58, 36, 74, 3, 'far'],
  [100, 28, 118, 2, 'near'],
  [168, 42, 92, 4, 'far'],
  [216, 30, 62, 3, 'near'],
  [252, 34, 134, 3, 'far'],
  [292, 46, 78, 4, 'near'],
  [344, 30, 112, 2, 'far'],
  [380, 48, 56, 4, 'near'],
  [434, 32, 96, 3, 'far'],
  [472, 40, 68, 4, 'near'],
  [518, 28, 122, 2, 'far'],
  [552, 48, 60, 4, 'near'],
]

const WINDOWS = TOWERS.flatMap(([x, width, height, across], t) => {
  const gap = width / (across + 1)
  return Array.from({ length: Math.floor((height - 16) / 13) * across }, (_, i) => ({
    x: Number((x + gap * ((i % across) + 1) - 2).toFixed(1)),
    y: -height + 10 + Math.floor(i / across) * 13,
    on: (i * 7 + t * 5) % 11 < 5,
  })).filter((w) => w.on)
})
const WINDOW_PATH = WINDOWS.map((w) => `M${w.x} ${w.y}h4v6h-4z`).join('')

/** Lights lying on the lagoon: x, y, width. */
const GLINTS: Array<[number, number, number]> = [
  [-250, 18, 34], [-176, 26, 58], [-96, 16, 40], [-40, 24, 80], [-22, 33, 44], [66, 17, 46],
  [108, 28, 64], [190, 20, 38], [262, 30, 54], [330, 18, 42], [420, 26, 50], [510, 19, 36],
  [-360, 28, 44], [-470, 20, 60], [-600, 30, 48], [-720, 21, 40], [-850, 27, 56], [620, 28, 44],
]

const BURSTS = [
  buildFirework(14, 4, 100),
  buildFirework(16, 4, 100),
  buildFirework(12, 3, 100),
]

/** A firework made of pearls that opens, hangs in the sky and fades. */
function Firework({
  className,
  kind,
  tone,
  tip,
  delay,
  active,
}: {
  className: string
  kind: 0 | 1 | 2
  tone: string
  tip: string
  delay: number
  active: boolean
}) {
  const rings = BURSTS[kind]
  return (
    <svg viewBox="-110 -110 220 220" className={`absolute overflow-visible ${className}`}>
      <g className={active ? 'hero-burst' : undefined} style={{ animationDelay: `${delay}s` }}>
        {rings.map((d, i) => (
          <path key={i} d={d} fill={i === rings.length - 1 ? tip : tone} />
        ))}
        <circle r="3.6" fill={tip} />
      </g>
    </svg>
  )
}

/** The year in lights, the way drone shows write it: every stroke is a row of pearls. */
function YearInLights({ year, active }: { year: number; active: boolean }) {
  const digits = String(year).split('')
  return (
    <svg viewBox={`-6 -6 ${digits.length * 76} 112`} className="block w-full h-auto overflow-visible">
      {digits.map((digit, i) => (
        <g key={i} transform={`translate(${i * 76} 0)`}>
          <path
            d={getDigitPath(digit)}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="6.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="0 10.4"
            className={active ? 'hero-year-in' : undefined}
            style={{ animationDelay: `${300 + i * 180}ms` }}
          />
        </g>
      ))}
    </svg>
  )
}

/** Danfo, the Lagos minibus, crossing the bridge into the new year. */
function Danfo() {
  return (
    <g>
      <path d="M2 -5V-15a4 4 0 0 1 4-4H31c3 0 5 2 6 5l2 5v4z" fill="#F5ECF8" />
      <path d="M2 -9.5H38.5" stroke="#7B2D8E" strokeWidth="2.4" />
      <path d="M6 -16.5h6v4H6zM14.5 -16.5h6v4h-6zM23 -16.5h6v4h-6zM31.5 -16.5c2 0 3 1.6 3.6 4h-3.6z" fill="#40144D" />
      <circle cx="10" cy="-4" r="3.6" fill="#2C0D34" stroke="#D8B4FE" strokeWidth="1.4" />
      <circle cx="31" cy="-4" r="3.6" fill="#2C0D34" stroke="#D8B4FE" strokeWidth="1.4" />
    </g>
  )
}

/**
 * The Lekki-Ikoyi bridge at midnight. Drawn around the foot of its pylon
 * (0,0 = where the pylon meets the deck), so CSS can stand it anywhere.
 */
function LagosNight({ active }: { active: boolean }) {
  return (
    <svg width="2" height="2" viewBox="0 0 2 2" className="block overflow-visible">
      {/* Rings of plum light in the sky */}
      <g className={active ? 'hero-dawn' : undefined}>
        <circle cy="-160" r="330" fill="#5A1D6A" />
        <circle cy="-160" r="238" fill="#7B2D8E" />
        <circle cy="-160" r="284" fill="none" stroke="#D8B4FE" strokeOpacity="0.35" strokeWidth="1" />
      </g>

      {/* Skyline */}
      {TOWERS.map(([x, width, height, , tone]) => (
        <rect key={x} x={x} y={-height} width={width} height={height} rx="2" fill={tone === 'near' ? '#2C0D34' : '#40144D'} />
      ))}
      <path d="M-155 -128V-158M114 -118V-140M269 -134V-160M532 -122V-146" stroke="#40144D" strokeWidth="2.4" strokeLinecap="round" />
      <path d={WINDOW_PATH} fill="#D8B4FE" />

      {/* Lagoon */}
      <rect x={-DECK_HALF} y="-2" width={DECK_HALF * 2} height="240" fill="#2C0D34" />
      {GLINTS.map(([x, y, width], i) => (
        <path
          key={i}
          d={`M${x} ${y}h${width}`}
          stroke={i % 3 === 0 ? '#D8B4FE' : '#7B2D8E'}
          strokeWidth="2"
          strokeLinecap="round"
          className={active ? 'hero-glint' : undefined}
          style={{ animationDelay: `${(i % 6) * 0.5}s` }}
        />
      ))}

      {/* Bridge: piers, cables, pylon, deck */}
      <path d={PIERS.map((x) => `M${x - 6} 4h12l-2 26h-8z`).join('')} fill="#5A1D6A" />
      <g stroke="#E9D5FF" strokeWidth="1.15" strokeLinecap="round">
        {CABLES.map((c) => (
          <g key={c.reach}>
            <path d={`M0 ${c.mastY}L${-c.reach} 0`} pathLength={1} className={active ? 'hero-cable' : undefined} />
            <path d={`M0 ${c.mastY}L${c.reach} 0`} pathLength={1} className={active ? 'hero-cable' : undefined} />
          </g>
        ))}
      </g>
      <path d="M0 -318L-6 -206C-10 -140 -34 -62 -36 4L-22 40H-11L-22 4C-21 -52 -8 -112 0 -158Z" fill="#FFFFFF" />
      <path d="M0 -318L6 -206C10 -140 34 -62 36 4L22 40H11L22 4C21 -52 8 -112 0 -158Z" fill="#D8B4FE" />
      <path d="M-25 -30H25" stroke="#FFFFFF" strokeWidth="5" />
      <circle cy="-322" r="4" fill="#FFFFFF" className={active ? 'christmas-twinkle' : undefined} />
      <rect x={-DECK_HALF} y="-2" width={DECK_HALF * 2} height="7" fill="#F5ECF8" />
      <rect x={-DECK_HALF} y="5" width={DECK_HALF * 2} height="4" fill="#9B4DB0" />
      <g className={active ? 'hero-drive' : undefined} style={{ transform: 'translateX(118px)' }}>
        <Danfo />
      </g>
    </svg>
  )
}

/**
 * New Year slide: midnight over Lagos. The year is written in the sky above
 * the Lekki-Ikoyi bridge, pearl fireworks open around it and a danfo drives
 * across. Flat plum only: no gradient, no shadow. Every motion is transform,
 * opacity or dash offset, runs only while the slide shows, and is off under
 * reduced motion (see `hero-*` in globals.css).
 */
export function NewYearHeroIllustration({ year, active = true }: NewYearHeroIllustrationProps) {
  return (
    <div
      data-testid="new-year-hero-illustration"
      aria-hidden="true"
      className="absolute inset-x-0 top-0 bottom-[73px] overflow-hidden bg-[#40144D] select-none"
    >
      <div className="absolute bottom-[26px] left-[calc(100%-92px)] scale-[0.68] sm:bottom-[16px] sm:left-[calc(100%-84px)] sm:scale-[0.62] md:left-[calc(100%-130px)] md:scale-[0.86] lg:bottom-[36px] lg:left-[calc(max(0px,50%-640px)+min(960px,100%-250px))] lg:scale-[1.08] lg:[@media(min-height:840px)]:scale-[1.2] lg:[@media(min-height:900px)]:scale-[1.35]">
        <LagosNight active={active} />
      </div>

      <Firework className="right-[16px] top-[330px] w-[84px] min-[360px]:right-[112px] min-[360px]:top-[246px] sm:right-[132px] sm:top-[96px] sm:w-[96px] md:right-[180px] md:w-[150px] lg:right-auto lg:left-[calc(max(0px,50%-640px)+500px)] lg:top-[64px] lg:w-[210px]" kind={0} tone="#D8B4FE" tip="#FFFFFF" delay={0} active={active} />
      <Firework className="hidden min-[360px]:block right-[8px] top-[276px] w-[60px] sm:right-[-20px] sm:top-[110px] sm:w-[90px] md:right-[-30px] md:top-[120px] md:w-[140px] lg:right-auto lg:left-[calc(max(0px,50%-640px)+1012px)] lg:top-[116px] lg:w-[172px]" kind={1} tone="#E9D5FF" tip="#FFFFFF" delay={-1.7} active={active} />
      <Firework className="hidden lg:block lg:left-[calc(max(0px,50%-640px)+704px)] top-[178px] w-[104px]" kind={2} tone="#E9D5FF" tip="#FFFFFF" delay={-3.1} active={active} />
      <Firework className="hidden min-[1500px]:block left-[calc(50%+660px)] top-[36px] w-[230px]" kind={1} tone="#D8B4FE" tip="#FFFFFF" delay={-2.4} active={active} />
      <Firework className="hidden min-[1700px]:block left-[calc(50%-920px)] top-[120px] w-[190px]" kind={0} tone="#D8B4FE" tip="#FFFFFF" delay={-4.2} active={active} />

      <div className="absolute max-sm:left-4 top-[356px] min-[360px]:max-sm:top-auto min-[360px]:max-sm:bottom-[128px] w-[150px] sm:w-[176px] sm:right-[42px] sm:top-[34px] lg:right-auto lg:top-[30px] lg:left-[calc(max(0px,50%-640px)+min(960px,100%-250px)-116px)] lg:w-[232px]">
        <YearInLights year={year} active={active} />
      </div>
    </div>
  )
}

export default NewYearHeroIllustration
