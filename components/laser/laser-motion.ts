/** Geometry shared by the two laser stages. Every point is in artwork pixels. */
export type Point = { x: number; y: number }

export const ART = { w: 1024, h: 1536 }

export function distanceToSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = dx * dx + dy * dy
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}

export function insidePolygon(p: Point, polygon: ReadonlyArray<readonly [number, number]>) {
  let inside = false
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const [xi, yi] = polygon[i]
    const [xj, yj] = polygon[j]
    if (yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Walks `step` pixels along a route, dropping the stops it passes. */
export function advance(from: Point, route: Point[], step: number): Point {
  let at = from
  while (route.length) {
    const next = route[0]
    const gap = Math.hypot(next.x - at.x, next.y - at.y)
    if (gap > step) {
      return { x: at.x + ((next.x - at.x) * step) / gap, y: at.y + ((next.y - at.y) * step) / gap }
    }
    step -= gap
    at = next
    route.shift()
  }
  return at
}

/** Repeatable noise, so the same hairs grow in the same place on every visit. */
export function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type Hair = Point & { angle: number; length: number; bend: number; width: number }

type Patch = { edge: ReadonlyArray<readonly [number, number]>; angle: (p: Point) => number }

const PI = Math.PI

/** Skin that carries hair in back.webp, with the way it lies on each part. */
const PATCHES: Patch[] = [
  {
    // Back, fanning out from the spine.
    edge: [
      [0, 878], [110, 818], [196, 745], [228, 650], [290, 700], [400, 782], [520, 818], [600, 812],
      [700, 800], [800, 905], [835, 945], [780, 1030], [728, 1262], [400, 1326], [0, 1346],
    ],
    angle: (p) => PI * 0.5 - (p.x - 300) * 0.0011 + Math.sin(p.y / 130) * 0.12,
  },
  {
    // Upper arm, running from the shoulder to the elbow.
    edge: [
      [600, 806], [700, 740], [775, 688], [860, 520], [895, 455], [1012, 440], [1024, 600], [985, 780],
      [885, 920], [840, 940],
    ],
    angle: (p) => -PI * 0.33 + Math.sin(p.x / 90) * 0.12,
  },
  {
    // Forearm, running from the elbow to the wrist.
    edge: [[640, 40], [700, 55], [860, 160], [985, 275], [1018, 340], [1000, 430], [900, 438], [825, 325], [735, 200], [655, 120]],
    angle: (p) => -PI * 0.76 + Math.sin(p.y / 80) * 0.12,
  },
]

export function growHairs(spacing = 19): Hair[] {
  const random = seeded(7)
  const hairs: Hair[] = []
  for (let y = 40; y < ART.h; y += spacing) {
    for (let x = 0; x < ART.w; x += spacing) {
      const p = { x: x + random() * spacing, y: y + random() * spacing }
      const jitter = random() - 0.5
      const length = 24 + random() * 20
      const bend = (random() - 0.35) * 13
      const width = 1.7 + random() * 1.1
      const patch = PATCHES.find((candidate) => insidePolygon(p, candidate.edge))
      if (patch) hairs.push({ ...p, angle: patch.angle(p) + jitter * 0.55, length, bend, width })
    }
  }
  return hairs
}
