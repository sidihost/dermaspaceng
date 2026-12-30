/** Small, testable rules behind the homepage hero slider. */

import { sampleGarlandLights, type LightPoint } from './christmas-hero-math'

const SWIPE_MIN_DISTANCE = 45

/**
 * Turns a finger movement into a slide step: 1 = next, -1 = previous,
 * 0 = leave it alone. Mostly vertical movement is the visitor scrolling.
 */
export function getSwipeStep(deltaX: number, deltaY: number): -1 | 0 | 1 {
  if (Math.abs(deltaX) < SWIPE_MIN_DISTANCE) return 0
  if (Math.abs(deltaX) < Math.abs(deltaY) * 1.5) return 0
  return deltaX < 0 ? 1 : -1
}

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

/**
 * Where the full photo has to start so that it sits exactly on its arch
 * thumbnail: scaled to the thumbnail's height, with the sides clipped to the
 * thumbnail's width. `clip` is in the photo's own pixels.
 */
export function getThumbnailOrigin(thumb: Box, stage: Box) {
  if (!thumb.width || !thumb.height || !stage.width || !stage.height) return null
  const scale = Math.max(thumb.height / stage.height, thumb.width / stage.width)
  const clip = (stage.width - thumb.width / scale) / 2
  return {
    x: thumb.left - stage.left - clip * scale,
    y: thumb.top - stage.top,
    scale,
    clip,
  }
}

/** Rounded, so the server and the browser print the same SVG. */
const round = (value: number) => Number(value.toFixed(2))

/**
 * A firework as rings of pearls. Each ring is one path; the outer pearls are
 * larger and hang a little lower, as sparks do once gravity takes them.
 */
export function buildFirework(rays: number, rings: number, radius: number): string[] {
  return Array.from({ length: rings }, (_, ring) => {
    const reach = (ring + 1) / rings
    const size = 1.6 + reach * 2.8
    return Array.from({ length: rays }, (_, ray) => {
      const angle = (ray / rays) * Math.PI * 2 + (ring % 2 ? Math.PI / rays : 0)
      const x = round(Math.cos(angle) * radius * reach * 0.94)
      const y = round(Math.sin(angle) * radius * reach * 0.88 + reach * reach * radius * 0.1)
      return `M${round(x - size)} ${y}a${round(size)} ${round(size)} 0 1 0 ${round(size * 2)} 0a${round(size)} ${round(size)} 0 1 0 ${round(-size * 2)} 0`
    }).join('')
  })
}

const DIGIT_PATHS: Record<string, string> = {
  '0': 'M30 0C48 0 58 20 58 50S48 100 30 100S2 80 2 50S12 0 30 0Z',
  '1': 'M12 20L34 0V100',
  '2': 'M4 26C6 8 18 0 31 0C46 0 57 10 57 26C57 50 22 72 4 100H58',
  '3': 'M5 16C12 5 21 0 31 0C46 0 55 9 55 23C55 38 44 47 26 47C46 47 58 57 58 73C58 90 46 100 30 100C18 100 8 95 2 84',
  '4': 'M46 100V0L2 68H60',
  '5': 'M54 0H12L7 44C14 38 22 35 31 35C48 35 58 48 58 66C58 86 46 100 29 100C17 100 8 95 2 84',
  '6': 'M50 8C43 2 38 0 32 0C13 0 3 22 3 58C3 84 14 100 31 100C47 100 58 88 58 69C58 51 47 40 32 40C17 40 6 51 3 66',
  '7': 'M2 0H58L22 100',
  '8': 'M30 46C16 46 7 37 7 23S16 0 30 0S53 9 53 23S44 46 30 46C13 46 2 57 2 73S13 100 30 100S58 89 58 73S47 46 30 46Z',
  '9': 'M57 34C54 49 43 60 28 60C13 60 2 49 2 31C2 12 13 0 29 0C46 0 57 16 57 42C57 78 47 100 28 100C22 100 17 98 10 92',
}

/** One digit of the year in the New Year sky, drawn in a 60 x 100 box. */
export function getDigitPath(digit: string): string {
  return DIGIT_PATHS[digit] ?? ''
}

/**
 * Pearls set along part of the circle's rim, in a 1000 x 1000 box.
 * Angles in degrees: 0 is three o'clock, negative is up.
 */
export function getRimPearls(count: number, from: number, to: number, radius: number) {
  return Array.from({ length: count }, (_, i) => {
    const angle = ((from + ((to - from) * i) / Math.max(1, count - 1)) * Math.PI) / 180
    return { x: round(500 + Math.cos(angle) * radius), y: round(500 + Math.sin(angle) * radius) }
  })
}

/** One skirt of the Christmas tree: its outline, the pearls across it and where baubles hang. */
export function buildScallopTier(top: number, bottom: number, y0: number, y1: number, scallops: number) {
  const width = (bottom * 2) / scallops
  const arcs = Array.from({ length: scallops }, () => `a${round(width / 2)} ${round(width / 2.6)} 0 0 0 ${round(width)} 0`)
  const middle = (top + bottom) / 2
  const pearls = scallops + 1
  return {
    d: `M${-top} ${y0}L${-bottom} ${y1}${arcs.join('')}L${top} ${y0}Z`,
    garland: Array.from({ length: pearls }, (_, i) => {
      const t = (i + 0.5) / pearls
      return {
        x: round(-middle + middle * 2 * t),
        y: round((y0 + y1) / 2 + 8 + Math.sin(t * Math.PI) * 9),
      }
    }),
    joins: Array.from({ length: scallops - 1 }, (_, i) => ({ x: round(-bottom + width * (i + 1)), y: y1 })),
  }
}

/** A string of lights that sags between two points. */
export function hangLights(from: LightPoint, to: LightPoint, sag: number, count: number) {
  const control = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 + sag }
  return {
    d: `M${from.x} ${from.y}Q${control.x} ${control.y} ${to.x} ${to.y}`,
    lights: sampleGarlandLights(from, control, to, count),
  }
}
