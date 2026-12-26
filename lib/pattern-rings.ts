/**
 * Dermaspace pattern rings: petals, arches, beads and diamonds set around a
 * circle, the same shapes used on the emails and flyers. Every helper returns
 * SVG path data centred on 0,0, so a whole ring is one or two `<path>`s.
 */

export const PATTERN = {
  purple: '#7B2D8E',
  plum: '#4A1458',
  mid: '#8F45A3',
  lilac: '#C79BDB',
  mist: '#EBDCF2',
  ivory: '#FFF7EC',
  gold: '#F0B44C',
} as const

const TAU = Math.PI * 2
const n2 = (v: number) => String(Math.round(v * 100) / 100)

function pt(r: number, a: number): string {
  return `${n2(r * Math.sin(a))} ${n2(-r * Math.cos(a))}`
}

/** Which of the `count` items to draw: all, or every other one for two-colour rings. */
export type Pick = 'all' | 'even' | 'odd'

function each(count: number, pick: Pick, draw: (i: number) => string): string {
  let d = ''
  for (let i = 0; i < count; i++) {
    if (pick === 'all' || i % 2 === (pick === 'even' ? 0 : 1)) d += draw(i)
  }
  return d
}

export function circlePath(r: number, cx = 0, cy = 0): string {
  return `M${n2(cx - r)} ${n2(cy)}a${n2(r)} ${n2(r)} 0 1 0 ${n2(r * 2)} 0a${n2(r)} ${n2(r)} 0 1 0 ${n2(-r * 2)} 0Z`
}

export function petalPath(
  inner: number,
  outer: number,
  count: number,
  pick: Pick = 'all',
  { width = 0.95, offset = 0 }: { width?: number; offset?: number } = {},
): string {
  const w = TAU / count
  const mid = ((inner + outer) / 2) * 1.04
  const spread = (w / 2) * width * 1.33
  return each(count, pick, (i) => {
    const a = (i + offset) * w
    return `M${pt(inner, a)}Q${pt(mid, a - spread)} ${pt(outer, a)}Q${pt(mid, a + spread)} ${pt(inner, a)}Z`
  })
}

/** Centre line of each petal, drawn as a stroke. */
export function veinPath(inner: number, outer: number, count: number, offset = 0): string {
  const span = outer - inner
  return each(count, 'all', (i) => {
    const a = ((i + offset) * TAU) / count
    return `M${pt(inner + span * 0.2, a)}L${pt(inner + span * 0.74, a)}`
  })
}

export function trianglePath(inner: number, outer: number, count: number, pick: Pick = 'all'): string {
  const w = TAU / count
  return each(
    count,
    pick,
    (i) => `M${pt(inner, i * w)}L${pt(outer, (i + 0.5) * w)}L${pt(inner, (i + 1) * w)}Z`,
  )
}

export function beadPath(
  radius: number,
  count: number,
  size: number,
  pick: Pick = 'all',
  offset = 0,
): string {
  return each(count, pick, (i) => {
    const a = ((i + offset) * TAU) / count
    return circlePath(size, radius * Math.sin(a), -radius * Math.cos(a))
  })
}

export function diamondPath(inner: number, outer: number, count: number, pick: Pick = 'all'): string {
  const w = TAU / count
  const mid = (inner + outer) / 2
  return each(
    count,
    pick,
    (i) =>
      `M${pt(inner, i * w)}L${pt(mid, i * w - w * 0.36)}L${pt(outer, i * w)}L${pt(mid, i * w + w * 0.36)}Z`,
  )
}

/** Rounded arch; `level` 0 is the outer arch, 1 and 2 nest inside it. */
export function archPath(inner: number, outer: number, count: number, level: number): string {
  const w = TAU / count
  const f = 1 - level * 0.26
  const half = inner * Math.tan(w / 2) * f * 1.02
  const shoulder = outer - (outer - inner) * (1 - f) * 0.72 - half
  const base = inner - 4
  return each(count, 'all', (i) => {
    const a = i * w
    const p = (x: number, r: number) => {
      const cos = Math.cos(a)
      const sin = Math.sin(a)
      return `${n2(x * cos + r * sin)} ${n2(x * sin - r * cos)}`
    }
    return `M${p(-half, base)}L${p(-half, shoulder)}A${n2(half)} ${n2(half)} 0 0 1 ${p(half, shoulder)}L${p(half, base)}Z`
  })
}
