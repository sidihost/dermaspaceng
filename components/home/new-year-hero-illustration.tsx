'use client'

import {
  DecoScaleLattice,
  NewYearSkyline,
  PearlBurst,
  PearlBurstShape,
  ScallopValance,
} from '@/components/shared/festive-patterns'

interface NewYearHeroIllustrationProps {
  active?: boolean
}

const CLOCK_TICKS = Array.from({ length: 12 }, (_, i) => {
  const a = (i * 30 * Math.PI) / 180
  const major = i % 3 === 0
  const r1 = major ? 24 : 27
  return {
    x1: Number((80 + Math.sin(a) * r1).toFixed(2)),
    y1: Number((150 - Math.cos(a) * r1).toFixed(2)),
    x2: Number((80 + Math.sin(a) * 31).toFixed(2)),
    y2: Number((150 - Math.cos(a) * 31).toFixed(2)),
    major,
  }
})

/**
 * Deco clock tower a minute before midnight: plum tower with lit windows,
 * a frost clock face, a spire with a pearl. Drawn in a 160 x 300 box so the
 * same scene serves the desktop tableau and the phone vignette.
 */
function ClockTower({ active }: { active: boolean }) {
  return (
    <g>
      {/* Spire and cap */}
      <path d="M80 34 L96 92 H64 Z" fill="#3E104B" stroke="#D8B4FE" strokeWidth="1.2" strokeLinejoin="round" />
      <path d="M80 34 L96 92 H80 Z" fill="#5A1D6A" />
      <line x1="80" y1="14" x2="80" y2="34" stroke="#E9D5FF" strokeWidth="1.4" />
      <circle cx="80" cy="12" r="4" fill="#F5ECF8" className={active ? 'christmas-twinkle' : undefined} />
      <rect x="54" y="90" width="52" height="16" rx="3" fill="#9B4DB0" />
      <path d="M58 98 H102" stroke="#F5ECF8" strokeWidth="1.2" />

      {/* Tower body */}
      <rect x="46" y="104" width="68" height="190" rx="4" fill="#5A1D6A" />
      <rect x="80" y="104" width="34" height="190" rx="2" fill="#3E104B" />
      {/* Deco fan above the clock */}
      <path d="M58 118 A22 22 0 0 1 102 118" stroke="#D8B4FE" strokeWidth="1.2" fill="none" />
      <path d="M64 118 A16 16 0 0 1 96 118" stroke="#E9D5FF" strokeOpacity="0.7" strokeWidth="1" fill="none" />

      {/* Clock face */}
      <circle cx="80" cy="150" r="36" fill="#7B2D8E" />
      <circle cx="80" cy="150" r="32" fill="#F5ECF8" stroke="#E9D5FF" strokeWidth="1.2" />
      <g stroke="#7B2D8E" strokeLinecap="round">
        {CLOCK_TICKS.map((t, i) => (
          <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} strokeWidth={t.major ? 2.4 : 1.3} />
        ))}
      </g>
      {/* 11:58 — hour hand just short of twelve, minute hand two minutes to */}
      <line x1="80" y1="150" x2="78.6" y2="132" stroke="#3E104B" strokeWidth="3" strokeLinecap="round" />
      <line x1="80" y1="150" x2="77" y2="124" stroke="#5A1D6A" strokeWidth="2" strokeLinecap="round" />
      <circle cx="80" cy="150" r="3.2" fill="#9B4DB0" />

      {/* Lit windows */}
      <g fill="#D8B4FE">
        <rect x="56" y="200" width="8" height="12" rx="2" />
        <rect x="72" y="200" width="8" height="12" rx="2" fillOpacity="0.55" />
        <rect x="88" y="200" width="8" height="12" rx="2" fill="#F5ECF8" />
        <rect x="56" y="228" width="8" height="12" rx="2" fillOpacity="0.55" />
        <rect x="72" y="228" width="8" height="12" rx="2" fill="#F5ECF8" />
        <rect x="88" y="228" width="8" height="12" rx="2" fillOpacity="0.55" />
      </g>
      {/* Arched door and plinth */}
      <path d="M70 294 V272 A10 10 0 0 1 90 272 V294 Z" fill="#9B4DB0" />
      <rect x="30" y="288" width="100" height="10" rx="3" fill="#9B4DB0" />
      <rect x="30" y="288" width="100" height="3" rx="1.5" fill="#E9D5FF" />
    </g>
  )
}

/**
 * NewYearHeroIllustration
 * -----------------------
 * Flat New Year tableau for the hero slider: deco fish-scale lattice, pearl
 * valance, pearl-ring fireworks with streamers, a clock tower at a minute to
 * midnight and a night skyline with lit windows.
 * Brand palette only, zero gradients, zero shadows, no Sparkles/Zap shapes;
 * motion reuses the `.christmas-*` classes (off under reduced motion) and is
 * frozen while the slide is not showing.
 */
export function NewYearHeroIllustration({ active = true }: NewYearHeroIllustrationProps) {
  return (
    <div
      data-testid="new-year-hero-illustration"
      aria-hidden="true"
      className="relative w-full h-full overflow-hidden bg-[#7B2D8E] select-none"
    >
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <DecoScaleLattice opacity={0.1} />
      </div>

      {/* Night skyline along the bottom, above the slide bar */}
      <div className="absolute inset-x-0 bottom-[74px] h-[60px] sm:h-[40px] lg:h-[48px] overflow-hidden pointer-events-none">
        <NewYearSkyline height={60} className="sm:hidden" />
        <NewYearSkyline height={40} className="hidden sm:block lg:hidden" />
        <NewYearSkyline height={48} className="hidden lg:block" />
      </div>

      <ScallopValance outer="#5A1D6A" inner="#D8B4FE" />

      {/* Desktop (lg+): arch tableau with the clock tower and fireworks */}
      <div className="hidden lg:flex absolute inset-x-0 top-0 bottom-[74px] right-[3%] xl:right-[9%] pt-4 items-end justify-end pointer-events-none">
        <svg viewBox="0 0 420 450" className="h-full max-h-[360px] xl:max-h-[435px] w-auto block" fill="none">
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
          <g transform="translate(130 140)">
            <ClockTower active={active} />
          </g>
          {/* Pearl-ring fireworks inside the arch */}
          <PearlBurstShape cx={112} cy={118} r={34} tone="#F5ECF8" animated={active} />
          <PearlBurstShape cx={318} cy={112} r={42} tone="#E9D5FF" animated={active} delay={0.8} />
          <PearlBurstShape cx={316} cy={236} r={24} tone="#D8B4FE" animated={active} delay={1.6} />
          <PearlBurstShape cx={104} cy={240} r={22} tone="#D8B4FE" animated={active} delay={1.2} />
          <PearlBurstShape cx={210} cy={70} r={16} tone="#F5ECF8" animated={active} delay={2} />
        </svg>
      </div>

      {/* Phones & tablets: fireworks top right, clock tower bottom right */}
      <div className="lg:hidden absolute inset-0 bottom-[74px] pointer-events-none overflow-hidden">
        <div className="absolute top-3 right-2 flex items-start gap-1">
          <PearlBurst className="hidden min-[420px]:block w-9 h-9 mt-6" tone="#D8B4FE" animated={active} />
          <PearlBurst className="w-11 h-11 min-[380px]:w-14 min-[380px]:h-14" animated={active} />
          <PearlBurst className="w-10 h-10 mt-9" tone="#E9D5FF" animated={active} />
        </div>
        <svg
          viewBox="0 0 160 300"
          className="absolute bottom-1 right-4 w-[74px] min-[380px]:w-[80px] md:w-[96px] md:right-8 h-auto block"
          fill="none"
        >
          <ClockTower active={active} />
        </svg>
      </div>

    </div>
  )
}

export default NewYearHeroIllustration
