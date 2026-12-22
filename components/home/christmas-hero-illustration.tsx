'use client'

import type { CSSProperties } from 'react'
import { useMemo } from 'react'
import {
  buildTreeTierPaths,
  generateFestiveSnowflakes,
  sampleGarlandLights,
} from '@/lib/christmas-hero-math'
import { CrystalLattice, ScallopValance, SnowyForestHills } from '@/components/shared/festive-patterns'

interface ChristmasHeroIllustrationProps {
  active?: boolean
}

const TONE_FILL: Record<'white' | 'lilac' | 'orchid', string> = {
  white: 'rgba(255, 255, 255, 0.86)',
  lilac: 'rgba(233, 213, 255, 0.82)',
  orchid: 'rgba(216, 180, 254, 0.72)',
}

/**
 * Geometric 6-arm snow crystal (pure flat SVG strokes, no Zap/Sparkles glyphs).
 */
function CrystalGlyph({ size, color }: { size: number; color: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <g stroke={color} strokeWidth="1.6" strokeLinecap="round">
        <line x1="12" y1="2" x2="12" y2="22" />
        <line x1="3.34" y1="7" x2="20.66" y2="17" />
        <line x1="20.66" y1="7" x2="3.34" y2="17" />
        <polyline points="9.5,5 12,7.5 14.5,5" />
        <polyline points="9.5,19 12,16.5 14.5,19" />
      </g>
    </svg>
  )
}

/* ------------------------------------------------------------------
 * Tree geometry (computed once at module load; pure + deterministic so
 * server and browser render identical SVG).
 * Drawn in the desktop tableau's coordinate space (viewBox 0 0 420 450).
 * ------------------------------------------------------------------ */
const TREE_CX = 210

const TREE_TIERS = [
  // bottom → top, so each upper tier overlaps the one beneath it
  buildTreeTierPaths(TREE_CX, 186, 344, 106, 6),
  buildTreeTierPaths(TREE_CX, 128, 262, 80, 4),
  buildTreeTierPaths(TREE_CX, 84, 186, 54, 4),
]

const GARLANDS = [
  { from: { x: 180, y: 148 }, control: { x: 210, y: 172 }, to: { x: 240, y: 148 }, lights: 4 },
  { from: { x: 158, y: 220 }, control: { x: 210, y: 252 }, to: { x: 262, y: 220 }, lights: 6 },
  { from: { x: 138, y: 298 }, control: { x: 210, y: 336 }, to: { x: 282, y: 298 }, lights: 8 },
].map((g) => ({
  ...g,
  d: `M${g.from.x} ${g.from.y} Q${g.control.x} ${g.control.y} ${g.to.x} ${g.to.y}`,
  points: sampleGarlandLights(g.from, g.control, g.to, g.lights),
}))

const LIGHT_FILLS = ['#7B2D8E', '#9B4DB0', '#5A1D6A']

const TREE_BAUBLES: Array<{ x: number; y: number; r: number; fill: string }> = [
  { x: 196, y: 126, r: 5.5, fill: '#9B4DB0' },
  { x: 228, y: 136, r: 4.5, fill: '#5A1D6A' },
  { x: 186, y: 196, r: 6, fill: '#5A1D6A' },
  { x: 236, y: 204, r: 5.5, fill: '#7B2D8E' },
  { x: 176, y: 254, r: 6, fill: '#7B2D8E' },
  { x: 246, y: 250, r: 6, fill: '#9B4DB0' },
  { x: 210, y: 284, r: 5, fill: '#7B2D8E' },
  { x: 166, y: 282, r: 6.5, fill: '#9B4DB0' },
  { x: 256, y: 278, r: 6, fill: '#5A1D6A' },
  { x: 148, y: 326, r: 7, fill: '#5A1D6A' },
  { x: 272, y: 322, r: 7, fill: '#7B2D8E' },
]

/**
 * The tree, its gifts, the serum bottle and the candle on the plinth.
 * Shared by the desktop tableau and the compact mobile vignette so both
 * read as the same scene.
 */
function TreeScene({ active }: { active: boolean }) {
  return (
    <g>
      {/* Tiers: flat two-tone frost (left #F5ECF8, right #E9D5FF) with a lilac hairline edge */}
      {TREE_TIERS.map((tier, i) => (
        <g key={i}>
          <path d={tier.full} fill="#F5ECF8" stroke="#D8B4FE" strokeWidth="1.2" strokeLinejoin="round" />
          <path d={tier.rightHalf} fill="#E9D5FF" />
        </g>
      ))}

      {/* Garlands with twinkling lights */}
      {GARLANDS.map((g, gi) => (
        <g key={gi}>
          <path d={g.d} stroke="#9B4DB0" strokeWidth="1.2" strokeLinecap="round" />
          {g.points.map((p, pi) => (
            <circle
              key={pi}
              cx={p.x}
              cy={p.y}
              r={2.6}
              fill={LIGHT_FILLS[(gi + pi) % LIGHT_FILLS.length]}
              className={active ? 'christmas-twinkle' : undefined}
              style={{ animationDelay: `${((gi * 3 + pi * 7) % 12) * 0.25}s` }}
            />
          ))}
        </g>
      ))}

      {/* Baubles on the branches, each with a small flat highlight */}
      {TREE_BAUBLES.map((b, i) => (
        <g key={i}>
          <circle cx={b.x} cy={b.y} r={b.r} fill={b.fill} />
          <circle cx={b.x - b.r * 0.35} cy={b.y - b.r * 0.35} r={b.r * 0.28} fill="#FFFFFF" fillOpacity="0.85" />
        </g>
      ))}

      {/* Snow-crystal topper (six arms, never a four-point star) */}
      <g className={active ? 'christmas-topper-glow' : undefined}>
        <circle cx={TREE_CX} cy="70" r="17" stroke="#E9D5FF" strokeOpacity="0.7" strokeWidth="1" />
      </g>
      <g stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round">
        <line x1={TREE_CX} y1="58" x2={TREE_CX} y2="82" />
        <line x1="199.6" y1="64" x2="220.4" y2="76" />
        <line x1="220.4" y1="64" x2="199.6" y2="76" />
        <polyline points="206.5,61 210,64.5 213.5,61" strokeWidth="1.4" />
        <polyline points="206.5,79 210,75.5 213.5,79" strokeWidth="1.4" />
      </g>
      <circle cx={TREE_CX} cy="70" r="3" fill="#FFFFFF" />

      {/* Architectural plinth */}
      <rect x="72" y="382" width="276" height="44" rx="6" fill="#5A1D6A" />
      <rect x="72" y="382" width="276" height="6" rx="3" fill="#9B4DB0" />

      {/* Apothecary serum bottle (left) */}
      <g>
        <rect x="92" y="330" width="34" height="52" rx="8" fill="#F5ECF8" />
        <rect x="97" y="344" width="24" height="22" rx="3" fill="#FFFFFF" stroke="#D8B4FE" strokeWidth="1" />
        <line x1="102" y1="352" x2="116" y2="352" stroke="#7B2D8E" strokeWidth="2" strokeLinecap="round" />
        <line x1="105" y1="358" x2="113" y2="358" stroke="#9B4DB0" strokeWidth="1.5" strokeLinecap="round" />
        <rect x="102" y="321" width="14" height="10" rx="3" fill="#9B4DB0" />
        <rect x="105" y="309" width="8" height="13" rx="4" fill="#5A1D6A" />
      </g>

      {/* Signature Dermaspace gift box (white, purple ribbon) */}
      <g>
        <rect x="146" y="336" width="58" height="46" rx="3" fill="#FFFFFF" />
        <rect x="190" y="336" width="14" height="46" rx="2" fill="#E9D5FF" />
        <rect x="142" y="326" width="66" height="13" rx="3.5" fill="#F5ECF8" />
        <rect x="190" y="326" width="18" height="13" rx="2" fill="#D8B4FE" />
        <rect x="169" y="326" width="11" height="56" fill="#7B2D8E" />
        <rect x="142" y="352" width="48" height="9" fill="#7B2D8E" />
        <rect x="190" y="352" width="14" height="9" fill="#5A1D6A" />
        <path d="M174.5 326 C161 308, 148 317, 163 326 Z" fill="#5A1D6A" />
        <path d="M174.5 326 C188 308, 201 317, 186 326 Z" fill="#D8B4FE" />
        <circle cx="174.5" cy="325" r="4.5" fill="#5A1D6A" />
      </g>

      {/* Second gift (orchid, frost ribbon) */}
      <g>
        <rect x="212" y="350" width="46" height="32" rx="3" fill="#9B4DB0" />
        <rect x="246" y="350" width="12" height="32" rx="2" fill="#7B2D8E" />
        <rect x="209" y="342" width="52" height="11" rx="3" fill="#5A1D6A" />
        <rect x="232" y="342" width="7" height="40" fill="#F5ECF8" />
        <path d="M235.5 342 C227 330, 219 336, 229 342 Z" fill="#F5ECF8" />
        <path d="M235.5 342 C244 330, 252 336, 242 342 Z" fill="#E9D5FF" />
        <circle cx="235.5" cy="341.5" r="3" fill="#F5ECF8" />
      </g>

      {/* Candle (right) */}
      <g>
        <rect x="285" y="344" width="30" height="38" rx="5" fill="#E9D5FF" />
        <rect x="290" y="352" width="20" height="3.5" rx="1.75" fill="#7B2D8E" />
        <line x1="300" y1="338" x2="300" y2="344" stroke="#5A1D6A" strokeWidth="1.6" />
        <path
          d="M300 318 C305 326, 305 335, 300 338 C295 335, 295 326, 300 318 Z"
          fill="#FFFFFF"
          className={active ? 'christmas-flame-flicker' : undefined}
        />
      </g>
    </g>
  )
}

/**
 * ChristmasHeroIllustration
 * -------------------------
 * Flat Dermaspace Christmas tableau for the hero slider: a frosted tree
 * with twinkling garland lights and a snow-crystal topper, gifts, the
 * serum bottle and a candle on the plinth, framed by the sanctuary arch
 * with hanging ornaments and a crescent moon.
 * Uses Dermaspace's exact site palette (#7B2D8E, #5A1D6A, #3E104B, #9B4DB0,
 * #D8B4FE, #E9D5FF, #F5ECF8, #FFFFFF), zero gradients, zero shadows and
 * zero Sparkles/Zap icons. Every animation is CSS transform/opacity, frozen
 * when the slide is not active and off under prefers-reduced-motion.
 */
export function ChristmasHeroIllustration({ active = true }: ChristmasHeroIllustrationProps) {
  const snowflakes = useMemo(() => generateFestiveSnowflakes(8, 20261225), [])

  return (
    <div
      data-testid="christmas-hero-illustration"
      aria-hidden="true"
      className="relative w-full h-full overflow-hidden bg-[#7B2D8E] select-none"
    >
      {/* Harlequin lattice with six-arm snow crystals across the whole slide (faint, behind the text) */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <CrystalLattice lineOpacity={0.08} crystalOpacity={0.26} />
      </div>

      {/* Snowy hills with an evergreen forest along the bottom, above the slide bar */}
      <div className="absolute inset-x-0 bottom-[74px] h-[64px] sm:h-[44px] lg:h-[52px] overflow-hidden pointer-events-none">
        <SnowyForestHills height={64} treeHeight={20} className="sm:hidden" />
        {/* Lower on tablet & desktop so the trust row stays on plain purple */}
        <SnowyForestHills height={44} treeHeight={13} className="hidden sm:block lg:hidden" />
        <SnowyForestHills height={52} treeHeight={15} className="hidden lg:block" />
      </div>

      {/* Two-tone scalloped valance with pearls along the top edge */}
      <ScallopValance />
      {/* Desktop (lg+): sanctuary arch tableau on the right */}
      <div className="hidden lg:flex absolute inset-x-0 top-0 bottom-[74px] right-[3%] xl:right-[9%] pt-4 pb-2 items-end justify-end pointer-events-none">
        <svg viewBox="0 0 420 450" className="h-full max-h-[360px] xl:max-h-[435px] w-auto block" fill="none">
          {/* Sanctuary arch linework */}
          <path
            d="M44 450 V206 C44 96 122 24 210 24 C298 24 376 96 376 206 V450"
            stroke="#D8B4FE"
            strokeOpacity="0.6"
            strokeWidth="1.5"
          />
          <path
            d="M64 450 V210 C64 114 130 46 210 46 C290 46 356 114 356 210 V450"
            stroke="#5A1D6A"
            strokeWidth="1.35"
          />

          {/* Crescent moon (two flat circles) and a quiet night sky */}
          <circle cx="146" cy="96" r="12" fill="#F5ECF8" />
          <circle cx="151.5" cy="91.5" r="10.5" fill="#7B2D8E" />
          <circle cx="274" cy="104" r="2.2" fill="#FFFFFF" fillOpacity="0.8" />
          <circle cx="252" cy="80" r="1.6" fill="#E9D5FF" fillOpacity="0.75" />
          <circle cx="168" cy="120" r="1.6" fill="#F5ECF8" fillOpacity="0.6" />
          <circle cx="96" cy="250" r="1.8" fill="#E9D5FF" fillOpacity="0.6" />
          <circle cx="328" cy="246" r="1.8" fill="#FFFFFF" fillOpacity="0.6" />

          {/* Left hanging plum bauble with a snow-crystal motif */}
          <g className={active ? 'christmas-sway-a' : undefined}>
            <line x1="104" y1="68" x2="104" y2="146" stroke="#E9D5FF" strokeWidth="1.25" />
            <rect x="97" y="144" width="14" height="7" rx="2.5" fill="#E9D5FF" />
            <path d="M104 144 C96 136, 88 140, 96 146 Z" fill="#D8B4FE" />
            <path d="M104 144 C112 136, 120 140, 112 146 Z" fill="#D8B4FE" />
            <circle cx="104" cy="176" r="25" fill="#5A1D6A" stroke="#E9D5FF" strokeWidth="1.3" />
            <g stroke="#F5ECF8" strokeWidth="1.5" strokeLinecap="round">
              <line x1="104" y1="163" x2="104" y2="189" />
              <line x1="92.7" y1="169.5" x2="115.3" y2="182.5" />
              <line x1="115.3" y1="169.5" x2="92.7" y2="182.5" />
              <circle cx="104" cy="176" r="3.2" fill="#5A1D6A" stroke="#F5ECF8" strokeWidth="1.4" />
            </g>
          </g>

          {/* Right finial drop ornament */}
          <g className={active ? 'christmas-sway-b' : undefined} style={{ animationDelay: '0.8s' }}>
            <line x1="316" y1="68" x2="316" y2="138" stroke="#E9D5FF" strokeWidth="1.25" />
            <rect x="310" y="136" width="12" height="6" rx="2" fill="#FFFFFF" />
            <path
              d="M316 142 C336 156, 340 182, 316 208 C292 182, 296 156, 316 142 Z"
              fill="#F5ECF8"
              stroke="#D8B4FE"
              strokeWidth="1.3"
            />
            <path d="M301 172 H331" stroke="#9B4DB0" strokeWidth="1.4" />
            <circle cx="316" cy="172" r="4" fill="#7B2D8E" />
          </g>

          <TreeScene active={active} />
        </svg>
      </div>

      {/* Phones & tablets: hanging-ornament garland top right + compact tree
          vignette beside the buttons, clear of the headline and trust row */}
      <div className="lg:hidden absolute inset-0 bottom-[74px] pointer-events-none overflow-hidden">
        <svg viewBox="0 0 190 90" className="absolute top-3 right-2 w-[132px] min-[380px]:w-[176px] h-auto block" fill="none">
          <path
            d="M12 10 C54 4, 126 12, 184 54"
            stroke="#D8B4FE"
            strokeOpacity="0.65"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M36 22 C76 16, 134 24, 184 68"
            stroke="#5A1D6A"
            strokeWidth="1.2"
            strokeLinecap="round"
          />

          {/* Leaves and pearl berries along the garland */}
          <ellipse cx="64" cy="14" rx="7" ry="3.2" transform="rotate(-14 64 14)" fill="#5A1D6A" />
          <ellipse cx="78" cy="17" rx="6.5" ry="3" transform="rotate(18 78 17)" fill="#9B4DB0" />
          <circle cx="90" cy="12" r="2.2" fill="#F5ECF8" fillOpacity="0.9" />
          <ellipse cx="136" cy="22" rx="6.5" ry="3" transform="rotate(24 136 22)" fill="#5A1D6A" />
          <circle cx="146" cy="27" r="2" fill="#F5ECF8" fillOpacity="0.9" />

          {/* Small drop crystal */}
          <g className={active ? 'christmas-sway-a' : undefined}>
            <line x1="36" y1="8" x2="36" y2="30" stroke="#E9D5FF" strokeWidth="1.1" />
            <path d="M36 30 L42 40 L36 52 L30 40 Z" fill="#5A1D6A" stroke="#E9D5FF" strokeWidth="1.15" />
            <circle cx="36" cy="40" r="2" fill="#FFFFFF" />
          </g>

          {/* Frost bauble */}
          <g className={active ? 'christmas-sway-b' : undefined}>
            <line x1="112" y1="12" x2="112" y2="28" stroke="#F5ECF8" strokeWidth="1.15" />
            <rect x="107" y="27" width="10" height="4.5" rx="1.8" fill="#5A1D6A" />
            <circle cx="112" cy="48" r="17" fill="#F5ECF8" />
            <path d="M95.5 46 H128.5" stroke="#9B4DB0" strokeWidth="1.3" />
            <path d="M96.5 53 H127.5" stroke="#D8B4FE" strokeWidth="1.1" />
            <circle cx="105" cy="41" r="2.6" fill="#FFFFFF" />
          </g>

          {/* Plum snow-crystal bauble */}
          <g className={active ? 'christmas-sway-a' : undefined} style={{ animationDelay: '0.6s' }}>
            <line x1="160" y1="30" x2="160" y2="46" stroke="#E9D5FF" strokeWidth="1.1" />
            <rect x="155.5" y="45" width="9" height="4" rx="1.6" fill="#E9D5FF" />
            <circle cx="160" cy="65" r="16" fill="#5A1D6A" stroke="#E9D5FF" strokeWidth="1.2" />
            <g stroke="#F5ECF8" strokeWidth="1.15" strokeLinecap="round">
              <line x1="160" y1="56" x2="160" y2="74" />
              <line x1="152.2" y1="60.5" x2="167.8" y2="69.5" />
              <line x1="167.8" y1="60.5" x2="152.2" y2="69.5" />
              <circle cx="160" cy="65" r="1.8" fill="#5A1D6A" stroke="#F5ECF8" strokeWidth="1" />
            </g>
          </g>

          <circle cx="76" cy="40" r="1.8" fill="#E9D5FF" fillOpacity="0.75" />
          <circle cx="142" cy="44" r="1.6" fill="#FFFFFF" fillOpacity="0.8" />
        </svg>

        {/* Compact tree vignette (same scene, cropped to the tree and plinth) */}
        <svg
          viewBox="68 52 284 376"
          className="absolute bottom-2 right-3 w-[112px] min-[380px]:w-[122px] md:w-[150px] md:right-6 h-auto block"
          fill="none"
        >
          <TreeScene active={active} />
        </svg>
      </div>

      {/* Deterministic drifting snowflakes */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {snowflakes.map((flake, i) => {
          const fill = TONE_FILL[flake.tone]
          const style = {
            left: `${flake.xPercent}%`,
            top: `${flake.topOffsetPercent}%`,
            '--flake-dur': `${flake.durationSec}s`,
            '--flake-delay': `${flake.delaySec}s`,
            '--flake-drift': `${flake.driftPx}px`,
          } as CSSProperties

          return (
            <span
              key={i}
              style={style}
              className={`absolute block ${active ? 'christmas-flake-fall' : 'opacity-0'} ${
                i > 7 ? 'hidden md:block' : ''
              }`}
            >
              {flake.variant === 'crystal' ? (
                <CrystalGlyph size={flake.sizePx} color={fill} />
              ) : (
                <span
                  className="block rounded-full"
                  style={{
                    width: flake.sizePx,
                    height: flake.sizePx,
                    backgroundColor: fill,
                  }}
                />
              )}
            </span>
          )
        })}
      </div>
    </div>
  )
}

export default ChristmasHeroIllustration
