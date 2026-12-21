/**
 * Pure helpers for the 3D Christmas centrepiece of the homepage hero
 * (components/home/christmas-3d-scene.ts). No three.js, React or DOM in
 * here, so the layout, the wreath and the snow are deterministic and
 * unit-testable (lib/christmas-3d-math.test.ts).
 *
 * The centrepiece is the Dermaspace mark in 3D: the crescent of the logo
 * woven from faceted leaves, with the butterfly inside it.
 */

/** Small seeded PRNG (mulberry32) so every render builds the same scene. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const DEG = Math.PI / 180

/**
 * The crescent of the Dermaspace logo: it starts near twelve o'clock,
 * sweeps down the left side and along the bottom, and ends at about four
 * o'clock, leaving the upper right open for the butterfly.
 * Angles in radians, counter-clockwise from +x (three o'clock), y up.
 */
export const CRESCENT_START = 112 * DEG
export const CRESCENT_END = 338 * DEG

/**
 * Thickness of the crescent at position t (0 at the top end, 1 at the
 * bottom-right end), in units of the wreath radius. Thin tips, full body
 * just past the middle, like the logo's moon.
 */
export function crescentThickness(t: number): number {
  const c = Math.min(1, Math.max(0, t))
  // Peak a little after the middle (lower left of the ring).
  const skew = Math.pow(c, 0.85)
  return 0.035 + 0.29 * Math.pow(Math.sin(Math.PI * skew), 0.9)
}

export type LeafTone = 0 | 1 | 2

export interface CrescentLeafSpec {
  /** Position along the crescent, 0..1, also the order of the entrance. */
  t: number
  /** Angle on the ring, radians. */
  theta: number
  /** Offset across the ring in the picture plane (units of radius). */
  radial: number
  /** Offset towards the viewer (units of radius). */
  depth: number
  /** Where the leaf faces around the wreath's tube, radians (0 = viewer). */
  tube: number
  /** Extra twist around the leaf's own normal, radians. */
  twist: number
  /** Leaf length in units of the radius. */
  scale: number
  /** 0 deep plum, 1 orchid, 2 lilac (front leaves are lighter). */
  tone: LeafTone
}

/**
 * Leaves of the crescent, laid like a laurel: at each step along the arc a
 * pair of leaves angled out to the inner and outer edge, plus a row of
 * leaves on top where the crescent is thick. `steps` pairs in total, so
 * the leaf count is about 2.6 x steps. Deterministic for a given seed.
 */
export function generateCrescentLeaves(steps: number, seed = 1225): CrescentLeafSpec[] {
  const rng = createRng(seed)
  const n = Math.max(0, Math.floor(steps))
  const leaves: CrescentLeafSpec[] = []
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const theta = CRESCENT_START + (CRESCENT_END - CRESCENT_START) * t
    const w = crescentThickness(t)
    const size = (0.17 + 0.36 * (w / 0.325)) * (0.92 + rng() * 0.16)
    for (const side of [-1, 1]) {
      const tube = side * (0.8 + rng() * 0.25)
      leaves.push({
        t,
        theta: theta + side * 0.012,
        radial: side * w * 0.55,
        depth: Math.cos(tube) * w * 0.55,
        tube,
        twist: side * (0.5 + rng() * 0.12),
        scale: size,
        tone: side < 0 ? 0 : 1,
      })
    }
    // Top row on the full part of the moon, offset half a step.
    if (w > 0.12) {
      const tt = Math.min(1, t + 0.5 / n)
      leaves.push({
        t: tt,
        theta: CRESCENT_START + (CRESCENT_END - CRESCENT_START) * tt,
        radial: (rng() * 2 - 1) * w * 0.12,
        depth: w * 0.78,
        tube: (rng() * 2 - 1) * 0.22,
        twist: (i % 2 ? 1 : -1) * 0.22,
        scale: size * 0.85,
        tone: 2,
      })
    }
  }
  return leaves
}

export interface SnowCrystalSpec {
  x: number
  y: number
  z: number
  size: number
  /** Fall speed, units of the wreath radius per second. */
  fall: number
  /** Tumble speeds around x and y, radians per second. */
  spinX: number
  spinY: number
  phase: number
}

/**
 * Six-fold snow crystals spread through a box around the centrepiece:
 * x in [-spanX, spanX], y in [-spanY, spanY], z in [-depth, depth].
 */
export function generateSnowCrystals(
  count: number,
  seed = 2512,
  spanX = 2.4,
  spanY = 1.9,
  depth = 1.4,
): SnowCrystalSpec[] {
  const rng = createRng(seed)
  const out: SnowCrystalSpec[] = []
  for (let i = 0; i < Math.max(0, Math.floor(count)); i++) {
    const z = (rng() * 2 - 1) * depth
    out.push({
      x: (rng() * 2 - 1) * spanX,
      y: (rng() * 2 - 1) * spanY,
      z,
      // Nearer crystals are larger and fall faster, for depth.
      size: 0.035 + 0.035 * rng() + 0.02 * (z / depth + 1),
      fall: 0.07 + 0.08 * rng() + 0.03 * (z / depth + 1),
      spinX: (rng() * 2 - 1) * 0.9,
      spinY: (rng() * 2 - 1) * 0.7,
      phase: rng() * Math.PI * 2,
    })
  }
  return out
}

/** Wraps a falling y back to the top of the snow box. */
export function wrapFall(y: number, spanY: number): number {
  const h = spanY * 2
  let v = (y + spanY) % h
  if (v < 0) v += h
  return v - spanY
}

export interface SceneLayout {
  /** Centre of the wreath in CSS pixels from the top-left of the hero. */
  cx: number
  cy: number
  /** Wreath radius in CSS pixels. */
  radius: number
  /** Phone or tablet: idle motion only, lower frame rate and pixel ratio. */
  compact: boolean
  /** Snow crystal count. */
  snow: number
  /** Leaf count of the crescent. */
  leaves: number
  /**
   * Orbit scale of the floating objects (x across, y up), in units of the
   * radius. Phones use flat orbits so the objects stay beside the
   * buttons instead of crossing the copy.
   */
  orbitX: number
  orbitY: number
  /** Half-size of the snow box around the piece, in units of the radius. */
  snowSpanX: number
  snowSpanY: number
}

/** Height of the white slide bar at the bottom of the hero (py-4 + 40px + 1px). */
export const HERO_BOTTOM_BAR_PX = 73

/** Outer edge of the leaves, in units of the wreath radius. */
export const CRESCENT_OUTER = 1.32

/**
 * Where the centrepiece sits in the hero, for a hero of width x height CSS
 * pixels. Keeps it clear of the left-aligned copy and buttons:
 * phones put it in the lower right beside the buttons, larger screens on
 * the right half.
 */
export function computeSceneLayout(width: number, height: number): SceneLayout {
  const w = Math.max(320, width)
  const purple = Math.max(300, height - HERO_BOTTOM_BAR_PX)
  if (w < 640) {
    // Below the description, right of the buttons, above the bottom bar.
    const radius = Math.min(w * 0.17, 76)
    return {
      cx: w - radius * 0.95,
      cy: purple - radius * CRESCENT_OUTER - 4,
      radius,
      compact: true,
      snow: 12,
      leaves: 26,
      orbitX: 0.8,
      orbitY: 0.5,
      // Snow stays below the description on phones.
      snowSpanX: 1.7,
      snowSpanY: 1.4,
    }
  }
  if (w < 1024) {
    const radius = Math.min(w * 0.125, purple * 0.24)
    return {
      cx: w * 0.8,
      cy: purple * 0.5,
      radius,
      compact: true,
      snow: 16,
      leaves: 30,
      orbitX: 0.9,
      orbitY: 0.85,
      snowSpanX: 2.2,
      snowSpanY: 1.8,
    }
  }
  const radius = Math.min(purple * 0.3, w * 0.125)
  return {
    cx: w - Math.min(w * 0.255, 420),
    cy: purple * 0.5 + 4,
    radius,
    compact: false,
    snow: 18,
    leaves: 56,
    orbitX: 0.8,
    orbitY: 0.8,
    snowSpanX: 2.4,
    snowSpanY: 1.9,
  }
}

export interface DeviceCapabilities {
  webgl: boolean
  reducedMotion: boolean
  /** navigator.deviceMemory in GB, undefined where the browser hides it. */
  deviceMemory?: number
  /** navigator.hardwareConcurrency, undefined where unknown. */
  hardwareConcurrency?: number
}

/**
 * '3d' only when WebGL works, the visitor has not asked for reduced motion
 * and the device does not look low-end (2 GB or less, 2 cores or fewer).
 * Otherwise the flat SVG illustration stays.
 */
export function chooseHeroRenderMode(caps: DeviceCapabilities): '3d' | 'svg' {
  if (!caps.webgl || caps.reducedMotion) return 'svg'
  if (typeof caps.deviceMemory === 'number' && caps.deviceMemory <= 2) return 'svg'
  if (typeof caps.hardwareConcurrency === 'number' && caps.hardwareConcurrency <= 2) return 'svg'
  return '3d'
}

/** Device pixel ratio for the canvas: capped at 1.5, 1.25 on phones. */
export function cappedPixelRatio(dpr: number, compact: boolean): number {
  const safe = Number.isFinite(dpr) && dpr > 0 ? dpr : 1
  return Math.min(safe, compact ? 1.25 : 1.5)
}

/** Minimum milliseconds between frames: about 30 fps on phones, uncapped otherwise. */
export function frameIntervalMs(compact: boolean): number {
  return compact ? 1000 / 30 - 2 : 0
}

/** Ease out with a small overshoot, for leaves popping into place. */
export function easeOutBack(x: number): number {
  const c = Math.min(1, Math.max(0, x))
  const s = 1.6
  return 1 + (s + 1) * Math.pow(c - 1, 3) + s * Math.pow(c - 1, 2)
}

/** Ease out cubic. */
export function easeOutCubic(x: number): number {
  const c = Math.min(1, Math.max(0, x))
  return 1 - Math.pow(1 - c, 3)
}

/**
 * Outline of one butterfly wing as a lens (vesica), the shape of the wings
 * in the Dermaspace mark: from the root at the body to a pointed tip.
 * Returns points from the root along one side to the tip and back along
 * the other side, excluding the root itself. 2D, units of the wreath radius.
 */
export function wingOutline(
  tipAngle: number,
  length: number,
  bulgeOuter: number,
  bulgeInner: number,
  stepsPerSide = 7,
): Array<[number, number]> {
  const dx = Math.cos(tipAngle)
  const dy = Math.sin(tipAngle)
  // Perpendicular, pointing "outer" (counter-clockwise of the tip direction).
  const px = -dy
  const py = dx
  const pts: Array<[number, number]> = []
  const side = (u: number, bulge: number, sign: number): [number, number] => {
    // Fuller towards the tip like the logo wing, pointed at the tip.
    const b = bulge * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.75) * sign
    return [dx * u * length + px * b, dy * u * length + py * b]
  }
  for (let i = 1; i <= stepsPerSide; i++) pts.push(side(i / (stepsPerSide + 1), bulgeOuter, 1))
  pts.push([dx * length, dy * length])
  for (let i = stepsPerSide; i >= 1; i--) pts.push(side(i / (stepsPerSide + 1), bulgeInner, -1))
  return pts
}
