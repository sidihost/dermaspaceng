/**
 * Pure geometry for the flat festive patterns (Christmas & New Year).
 * Every builder returns plain SVG path strings or point lists, computed
 * deterministically so server and browser render identical markup and the
 * shapes are unit-testable. No DOM, no randomness, no gradients.
 */

const fmt = (n: number) => Number(n.toFixed(2))

export interface LatticePaths {
  /** Diagonal harlequin grid lines (one path) */
  lines: string
  /** Six-arm snow crystals on every other lattice row (one path) */
  crystals: string
  /** Small pearls on the remaining rows */
  dots: Array<{ x: number; y: number }>
}

/**
 * Harlequin diamond lattice with six-arm crystals at the joins.
 * Rows sit every `cell / 2`; even rows carry crystals, odd rows pearls.
 */
export function buildCrystalLattice(
  width: number,
  height: number,
  cell = 56,
  crystalRadius = 4.5,
): LatticePaths {
  const lines: string[] = []
  for (let a = -height; a <= width + height; a += cell) {
    lines.push(`M${fmt(a)} 0L${fmt(a + height)} ${fmt(height)}`)
    lines.push(`M${fmt(a)} 0L${fmt(a - height)} ${fmt(height)}`)
  }

  const crystals: string[] = []
  const dots: Array<{ x: number; y: number }> = []
  const half = cell / 2
  const r = crystalRadius
  const dx = fmt(r * Math.cos(Math.PI / 6))
  const dy = fmt(r * Math.sin(Math.PI / 6))
  for (let row = 0; row * half <= height; row += 1) {
    const y = row * half
    const offset = row % 2 === 0 ? 0 : half
    for (let x = offset; x <= width; x += cell) {
      if (row % 4 === 0 || row % 4 === 2) {
        crystals.push(
          `M${fmt(x)} ${fmt(y - r)}V${fmt(y + r)}` +
            `M${fmt(x - dx)} ${fmt(y - dy)}L${fmt(x + dx)} ${fmt(y + dy)}` +
            `M${fmt(x + dx)} ${fmt(y - dy)}L${fmt(x - dx)} ${fmt(y + dy)}`,
        )
      } else {
        dots.push({ x: fmt(x), y: fmt(y) })
      }
    }
  }

  return { lines: lines.join(''), crystals: crystals.join(''), dots }
}

/**
 * A valance of half-circle scallops hanging from the top edge (y = 0),
 * spanning `width`. Returns a closed path ready to fill.
 */
export function buildScallopValance(width: number, depth: number, radius: number): string {
  const count = Math.max(1, Math.ceil(width / (radius * 2)))
  let d = `M0 0V${fmt(depth)}`
  for (let i = 0; i < count; i += 1) {
    const x2 = (i + 1) * radius * 2
    d += `A${fmt(radius)} ${fmt(radius)} 0 0 0 ${fmt(x2)} ${fmt(depth)}`
  }
  d += `V0Z`
  return d
}

/** Points where two neighbouring scallops meet (for pearls). */
export function scallopJoins(width: number, depth: number, radius: number) {
  const count = Math.max(1, Math.ceil(width / (radius * 2)))
  return Array.from({ length: count + 1 }, (_, i) => ({ x: fmt(i * radius * 2), y: fmt(depth) }))
}

export interface HillSpec {
  base: number
  amplitude: number
  wavelength: number
  phase: number
}

/** Height of a rolling hill at x (smooth sine, deterministic). */
export function hillY(x: number, hill: HillSpec): number {
  return fmt(hill.base + hill.amplitude * Math.sin((2 * Math.PI * x) / hill.wavelength + hill.phase))
}

/** Closed hill silhouette from x = 0 to width, filled down to `bottom`. */
export function buildHillPath(width: number, bottom: number, hill: HillSpec, step = 20): string {
  let d = `M0 ${fmt(bottom)}`
  for (let x = 0; x <= width; x += step) d += `L${fmt(x)} ${hillY(x, hill)}`
  d += `L${fmt(width)} ${hillY(width, hill)}L${fmt(width)} ${fmt(bottom)}Z`
  return d
}

/** Open ridge line of the same hill (for a snow rim). */
export function buildHillRidge(width: number, hill: HillSpec, step = 20): string {
  let d = ''
  for (let x = 0; x <= width; x += step) d += `${d ? 'L' : 'M'}${fmt(x)} ${hillY(x, hill)}`
  return d + `L${fmt(width)} ${hillY(width, hill)}`
}

export interface ForestTree {
  x: number
  baseY: number
  height: number
  tone: 0 | 1 | 2
}

/**
 * Evergreens standing exactly on a hill ridge. Spacing and heights cycle
 * through fixed sequences so the skyline reads hand-placed, not random.
 */
export function buildForest(width: number, hill: HillSpec, spacing = 46, minHeight = 22): ForestTree[] {
  const heightSteps = [1, 0.62, 0.85, 0.5, 0.95, 0.7]
  const nudges = [0, 9, -6, 12, -4, 7]
  const trees: ForestTree[] = []
  let i = 0
  for (let x = spacing / 2; x < width; x += spacing) {
    const tx = fmt(x + nudges[i % nudges.length])
    trees.push({
      x: tx,
      baseY: hillY(tx, hill),
      height: fmt(minHeight + minHeight * heightSteps[i % heightSteps.length]),
      tone: (i % 3) as 0 | 1 | 2,
    })
    i += 1
  }
  return trees
}

/** Three stacked tiers for a flat evergreen (one closed path). */
export function buildEvergreenPath(tree: ForestTree): string {
  const { x, baseY, height } = tree
  const w = height * 0.62
  const tiers = [
    { top: baseY - height, bottom: baseY - height * 0.5, half: w * 0.32 },
    { top: baseY - height * 0.72, bottom: baseY - height * 0.24, half: w * 0.42 },
    { top: baseY - height * 0.46, bottom: baseY - height * 0.06, half: w * 0.5 },
  ]
  const trunk = `M${fmt(x - 1.6)} ${fmt(baseY - height * 0.08)}h3.2V${fmt(baseY)}h-3.2Z`
  return (
    tiers
      .map((t) => `M${fmt(x)} ${fmt(t.top)}L${fmt(x + t.half)} ${fmt(t.bottom)}H${fmt(x - t.half)}Z`)
      .join('') + trunk
  )
}

/** Many small circles as one path (keeps the DOM light). */
export function buildDotsPath(points: Array<{ x: number; y: number }>, radius: number): string {
  const r = fmt(radius)
  return points
    .map((p) => `M${fmt(p.x - radius)} ${p.y}a${r} ${r} 0 1 0 ${fmt(radius * 2)} 0a${r} ${r} 0 1 0 ${fmt(-radius * 2)} 0`)
    .join('')
}

/** A firework drawn as a ring of pearls (no rays). */
export function buildDotRing(cx: number, cy: number, radius: number, count: number) {
  return Array.from({ length: count }, (_, i) => {
    const a = (i / count) * Math.PI * 2 - Math.PI / 2
    return { x: fmt(cx + Math.cos(a) * radius), y: fmt(cy + Math.sin(a) * radius) }
  })
}

/**
 * Art-deco fish-scale lattice for New Year: rows of half-circle arcs,
 * every other row offset by one radius.
 */
export function buildFishScale(width: number, height: number, radius = 22): string {
  let d = ''
  const rowStep = radius
  for (let row = 0; row * rowStep <= height + radius; row += 1) {
    const y = row * rowStep
    const offset = row % 2 === 0 ? 0 : radius
    for (let x = -radius * 2 + offset; x <= width + radius; x += radius * 2) {
      d += `M${fmt(x)} ${fmt(y)}A${fmt(radius)} ${fmt(radius)} 0 0 0 ${fmt(x + radius * 2)} ${fmt(y)}`
    }
  }
  return d
}

/** Serpentine streamer ribbon from (x, y) downward, as an open path. */
export function buildStreamer(x: number, y: number, length: number, amplitude: number, turns: number): string {
  const seg = length / (turns * 2)
  let d = `M${fmt(x)} ${fmt(y)}`
  for (let i = 0; i < turns * 2; i += 1) {
    const dir = i % 2 === 0 ? 1 : -1
    const y1 = y + seg * i
    d += `Q${fmt(x + dir * amplitude)} ${fmt(y1 + seg / 2)} ${fmt(x)} ${fmt(y1 + seg)}`
  }
  return d
}
