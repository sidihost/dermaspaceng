/**
 * Pure math & layout helpers for the clean flat Christmas Hero Sanctuary
 * illustration and the animated Laser Tech pulse geometry.
 * Decoupled from React/DOM so responsive framing, snowflake distributions,
 * and pulse-ring phases are deterministic and unit-testable.
 */

export interface SanctuaryViewportLayout {
  isCompact: boolean
  showFullSanctuary: boolean
  flakeCount: number
  archRightPercent: number
}

export interface FestiveSnowflakeSpec {
  xPercent: number
  topOffsetPercent: number
  sizePx: number
  durationSec: number
  delaySec: number
  driftPx: number
  variant: 'crystal' | 'dot'
  tone: 'white' | 'lilac' | 'orchid'
}

export interface PulseRingSpec {
  index: number
  delaySec: number
  durationSec: number
  baseRadius: number
}

/**
 * Computes responsive sanctuary framing so the Christmas architectural
 * tableau sits cleanly beside the left-aligned hero typography on tablet/desktop,
 * and simplifies gracefully on narrow mobile viewports.
 */
export function computeSanctuaryViewport(
  width: number,
  height: number,
): SanctuaryViewportLayout {
  const safeW = Math.max(width, 320)
  const safeH = Math.max(height, 360)

  if (safeW < 768) {
    return {
      isCompact: true,
      showFullSanctuary: false,
      flakeCount: 8,
      archRightPercent: 4,
    }
  }

  if (safeW < 1024) {
    return {
      isCompact: false,
      showFullSanctuary: true,
      flakeCount: 12,
      archRightPercent: safeH > 500 ? 6 : 5,
    }
  }

  return {
    isCompact: false,
    showFullSanctuary: true,
    flakeCount: 16,
    archRightPercent: 8,
  }
}

/**
 * Deterministic LCG PRNG for reproducible snowflake positions without hydration drift.
 */
function createRng(seed: number) {
  let state = (seed >>> 0) || 1
  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 0x100000000
  }
}

/**
 * Generates deterministic geometric snowflakes biased toward the right-hand
 * sanctuary showcase (52%–96% X) so left-aligned headline copy stays clean.
 */
export function generateFestiveSnowflakes(
  count: number,
  seed = 20261225,
): FestiveSnowflakeSpec[] {
  const safeCount = Math.max(0, Math.min(40, Math.floor(count)))
  const rand = createRng(seed)
  const specs: FestiveSnowflakeSpec[] = []

  for (let i = 0; i < safeCount; i++) {
    const toneRoll = rand()
    const tone: FestiveSnowflakeSpec['tone'] =
      toneRoll < 0.5 ? 'white' : toneRoll < 0.84 ? 'lilac' : 'orchid'

    // Keep most flakes in the right showcase half; allow a sparse high-altitude few across the sky
    const inRightShowcase = i % 4 !== 0
    const xPercent = inRightShowcase
      ? Number((52 + rand() * 44).toFixed(2))
      : Number((12 + rand() * 38).toFixed(2))

    specs.push({
      xPercent,
      topOffsetPercent: Number((-8 - rand() * 10).toFixed(2)),
      sizePx: i % 2 === 0 ? Math.round(10 + rand() * 6) : Math.round(4 + rand() * 3),
      durationSec: Number((11 + rand() * 8).toFixed(2)),
      delaySec: Number((rand() * 10).toFixed(2)),
      driftPx: Number(((rand() - 0.5) * 32).toFixed(1)),
      variant: i % 2 === 0 ? 'crystal' : 'dot',
      tone,
    })
  }

  return specs
}

/**
 * Computes evenly staggered concentric pulse rings for the animated laser handpiece.
 */
export function computeLaserPulseRings(
  count = 3,
  durationSec = 3.0,
): PulseRingSpec[] {
  const safeCount = Math.max(1, Math.min(6, Math.floor(count)))
  const safeDuration = Math.max(0.8, durationSec)
  const rings: PulseRingSpec[] = []

  for (let i = 0; i < safeCount; i++) {
    rings.push({
      index: i,
      delaySec: Number(((i * safeDuration) / safeCount).toFixed(2)),
      durationSec: safeDuration,
      baseRadius: 18 + i * 8,
    })
  }

  return rings
}

export interface WreathLeafSpec {
  x: number
  y: number
  rx: number
  ry: number
  rotate: number
  tone: 'back' | 'mid' | 'front'
}

/**
 * Leaves for the flat Christmas wreath: five concentric rings (two
 * back, two mid, one front) whose leaves tilt alternately off the tangent so the
 * wreath reads as hand-built rather than stamped. Pure and deterministic,
 * so server and client render the same SVG.
 */
export function generateWreathLeaves(
  cx: number,
  cy: number,
  r: number,
  scale = 1,
): WreathLeafSpec[] {
  const s = Math.max(0.2, scale)
  const perRing = 30
  const rings: Array<{ tone: WreathLeafSpec['tone']; offset: number; size: number; phase: number }> = [
    { tone: 'back', offset: 10 * s, size: 1.15, phase: 0 },
    { tone: 'back', offset: -10 * s, size: 1, phase: 0.5 },
    { tone: 'mid', offset: 4 * s, size: 1.05, phase: 0.25 },
    { tone: 'mid', offset: -4 * s, size: 0.95, phase: 0.75 },
    { tone: 'front', offset: 0, size: 0.55, phase: 0.1 },
  ]
  const leaves: WreathLeafSpec[] = []
  for (const ring of rings) {
    for (let i = 0; i < perRing; i++) {
      const t = (i + ring.phase) / perRing
      const angle = t * Math.PI * 2
      const radius = r + ring.offset
      const tilt = i % 2 === 0 ? 32 : -32
      leaves.push({
        x: round2(cx + radius * Math.cos(angle)),
        y: round2(cy + radius * Math.sin(angle)),
        rx: round2(12 * s * ring.size),
        ry: round2(5 * s * ring.size),
        rotate: round2((angle * 180) / Math.PI + 90 + tilt),
        tone: ring.tone,
      })
    }
  }
  return leaves
}

export interface ArchSnowSpec {
  x: number
  y: number
  r: number
  opacity: number
  durationSec: number
  delaySec: number
  drift: number
}

/**
 * Snow that falls inside the arched window of the Christmas hero slide
 * (SVG user units of the 480 x 470 desktop scene). Deterministic.
 */
export function generateArchSnow(count: number, seed = 20261225): ArchSnowSpec[] {
  const safeCount = Math.max(0, Math.min(40, Math.floor(count)))
  const rand = createRng(seed)
  const specs: ArchSnowSpec[] = []
  for (let i = 0; i < safeCount; i++) {
    const near = i % 3 === 0
    specs.push({
      x: round2(84 + rand() * 312),
      y: round2(30 + rand() * 40),
      r: round2(near ? 2.2 + rand() * 1.2 : 1 + rand() * 1),
      opacity: round2(near ? 0.9 : 0.45 + rand() * 0.3),
      durationSec: round2(near ? 9 + rand() * 3 : 13 + rand() * 6),
      // Negative delays start each flake part-way through its fall, so the
      // window is already snowing on the first frame.
      delaySec: round2(-rand() * 18),
      drift: round2((rand() - 0.5) * 36),
    })
  }
  return specs
}

function round2(n: number) {
  return Math.round(n * 100) / 100
}
