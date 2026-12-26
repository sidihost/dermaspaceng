/** Leaves for the account pictures, the same shapes as in our email banners. They grow up from 0,0. */
const n = Math.round

const FROND_HEIGHT = 620
const LEAFLETS = 8
const leaflet = (y: number, length: number, degrees: number) => {
  const a = (degrees * Math.PI) / 180
  const at = (px: number, py: number) =>
    `${n(px * Math.cos(a) - py * Math.sin(a))} ${n(y + px * Math.sin(a) + py * Math.cos(a))}`
  const w = FROND_HEIGHT * 0.055
  return `M${at(0, 0)}C${at(w, -length * 0.35)} ${at(w * 0.82, -length * 0.8)} ${at(0, -length)}C${at(-w * 0.82, -length * 0.8)} ${at(-w, -length * 0.35)} ${at(0, 0)}Z`
}

/** A palm-like frond: pairs of leaflets up a stem, and one at the tip. */
export const FROND =
  Array.from({ length: LEAFLETS }, (_, i) => {
    const t = 0.12 + (0.8 * i) / (LEAFLETS - 1)
    const length = FROND_HEIGHT * 0.39 * Math.sin(Math.PI * (0.25 + 0.7 * t))
    return [-1, 1].map((side) => leaflet(-FROND_HEIGHT * t, length, side * (62 - 26 * t))).join('')
  }).join('') + leaflet(-FROND_HEIGHT * 0.9, FROND_HEIGHT * 0.24, 0)
export const FROND_STEM = `M0 0V${n(-FROND_HEIGHT * 0.95)}`

const H = 520
/** A broad leaf with a midrib and veins. */
export const LEAF = `M0 0C${n(H * 0.36)} ${n(-H * 0.2)} ${n(H * 0.34)} ${n(-H * 0.7)} 0 ${-H}C${n(-H * 0.34)} ${n(-H * 0.7)} ${n(-H * 0.36)} ${n(-H * 0.2)} 0 0Z`
export const LEAF_VEINS =
  `M0 0V${n(-H * 0.94)}` +
  [0.2, 0.36, 0.52, 0.68]
    .flatMap((t) =>
      [-1, 1].map(
        (side) => `M0 ${n(-H * t)}L${n(side * H * 0.2 * Math.sin(Math.PI * Math.min(1, t + 0.12)))} ${n(-H * (t + 0.13))}`,
      ),
    )
    .join('')
