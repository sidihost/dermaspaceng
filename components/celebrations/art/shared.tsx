/**
 * Small flat shapes shared by the recap story artwork. Everything here is a
 * solid fill or a plain stroke in the brand palette: no gradients, no shadows.
 */

export const TONE = {
  ink: '#1a0d1f',
  night: '#3E104B',
  plum: '#5A1D6A',
  brand: '#7B2D8E',
  orchid: '#9B4DB0',
  lilac: '#D8B4FE',
  mist: '#E9D5FF',
  ivory: '#F5ECFA',
  white: '#FFFFFF',
} as const

/** Two decimals, so server and browser markup always match. */
export const px = (value: number) => Number(value.toFixed(2))

export function polar(cx: number, cy: number, radius: number, degrees: number) {
  const a = (degrees * Math.PI) / 180
  return { x: px(cx + Math.cos(a) * radius), y: px(cy + Math.sin(a) * radius) }
}

/** Filled dots as one path, so hundreds of pearls stay one element. */
export function dots(points: Array<{ x: number; y: number }>, radius: number) {
  const r = px(radius)
  return points
    .map((p) => `M${px(p.x - r)} ${p.y}a${r} ${r} 0 1 0 ${px(r * 2)} 0a${r} ${r} 0 1 0 ${px(-r * 2)} 0`)
    .join('')
}

/** Chrysanthemum firework: long and short rays with pearl tips. */
export function Firework({
  cx,
  cy,
  r,
  rays = 28,
  tone = TONE.white,
  soft = TONE.lilac,
  core = TONE.white,
  delay = 0,
  loop = false,
}: {
  cx: number
  cy: number
  r: number
  rays?: number
  tone?: string
  soft?: string
  core?: string
  delay?: number
  loop?: boolean
}) {
  const step = 360 / rays
  const line = (from: number, to: number, deg: number) => {
    const a = polar(cx, cy, from, deg)
    const b = polar(cx, cy, to, deg)
    return `M${a.x} ${a.y}L${b.x} ${b.y}`
  }
  const angles = Array.from({ length: rays }, (_, i) => i * step)
  const long = angles.filter((_, i) => i % 2 === 0)
  const short = angles.filter((_, i) => i % 2 === 1)
  const width = Math.max(1, r * 0.022)
  return (
    <g className={loop ? 'recap-burst-loop' : 'recap-burst'} style={{ animationDelay: `${delay}s` }}>
      <path d={long.map((a) => line(r * 0.34, r * 0.88, a)).join('')} stroke={tone} strokeWidth={width} strokeLinecap="round" fill="none" />
      <path d={short.map((a) => line(r * 0.26, r * 0.66, a)).join('')} stroke={soft} strokeWidth={width} strokeLinecap="round" fill="none" />
      <path d={dots(long.map((a) => polar(cx, cy, r, a)), r * 0.036)} fill={tone} />
      <path d={dots(short.map((a) => polar(cx, cy, r * 0.77, a)), r * 0.028)} fill={soft} />
      <path d={dots(long.map((a) => polar(cx, cy, r * 0.22, a)), r * 0.018)} fill={soft} />
      <circle cx={cx} cy={cy} r={px(r * 0.07)} fill={core} />
    </g>
  )
}

/** Party balloon with a flat highlight and a loose string. */
export function Balloon({
  cx,
  cy,
  r,
  tone,
  shine = TONE.white,
  string = 90,
  lean = 0,
  stringTone = TONE.orchid,
  delay = 0,
}: {
  cx: number
  cy: number
  r: number
  tone: string
  shine?: string
  string?: number
  lean?: number
  stringTone?: string
  delay?: number
}) {
  const bottom = cy + r * 1.2
  return (
    <g className="recap-float" style={{ animationDelay: `${delay}s` }}>
      <path
        d={`M${cx} ${px(bottom)}q${px(lean * 0.8 + 7)} ${px(string * 0.3)} ${px(lean * 0.5)} ${px(string * 0.6)}t${px(lean * 0.5)} ${px(string * 0.4)}`}
        stroke={stringTone}
        strokeWidth="1.3"
        fill="none"
      />
      <ellipse cx={cx} cy={cy} rx={r} ry={px(r * 1.18)} fill={tone} />
      <path d={`M${px(cx - r * 0.13)} ${px(bottom + r * 0.12)}h${px(r * 0.26)}l${px(-r * 0.13)} ${px(-r * 0.16)}z`} fill={tone} stroke={tone} strokeWidth="1.5" strokeLinejoin="round" />
      <path
        d={`M${px(cx - r * 0.62)} ${px(cy - r * 0.1)}a${px(r * 0.66)} ${px(r * 0.8)} 0 0 1 ${px(r * 0.42)} ${px(-r * 0.66)}`}
        stroke={shine}
        strokeWidth={px(Math.max(1.4, r * 0.1))}
        strokeLinecap="round"
        fill="none"
      />
    </g>
  )
}

/** Garden peony built from three rings of outlined petals. */
export function Peony({
  cx,
  cy,
  r,
  tones = [TONE.orchid, TONE.lilac, TONE.ivory],
  line = TONE.brand,
  turn = 0,
}: {
  cx: number
  cy: number
  r: number
  tones?: readonly [string, string, string]
  line?: string
  turn?: number
}) {
  const petals = (count: number, distance: number, size: number, offset: number) =>
    dots(Array.from({ length: count }, (_, i) => polar(cx, cy, distance, (i * 360) / count + offset + turn)), size)
  const w = px(Math.max(0.6, r * 0.035))
  return (
    <g stroke={line} strokeWidth={w}>
      <path d={petals(8, r * 0.62, r * 0.36, 0)} fill={tones[0]} />
      <path d={petals(7, r * 0.42, r * 0.3, 20)} fill={tones[1]} />
      <path d={petals(5, r * 0.22, r * 0.21, 8)} fill={tones[2]} />
      <circle cx={cx} cy={cy} r={px(r * 0.15)} fill={tones[1]} />
    </g>
  )
}

export function Leaf({ x, y, length, angle, tone }: { x: number; y: number; length: number; angle: number; tone: string }) {
  const w = px(length * 0.32)
  return (
    <path
      d={`M0 0Q${px(length * 0.45)} ${-w} ${length} 0Q${px(length * 0.45)} ${w} 0 0Z`}
      fill={tone}
      transform={`translate(${x} ${y}) rotate(${angle})`}
    />
  )
}

/** Little butterfly in flight, a nod to the winged logo. */
export function Butterfly({ x, y, size, angle = 0, wing = TONE.brand, inner = TONE.lilac, body = TONE.night }: { x: number; y: number; size: number; angle?: number; wing?: string; inner?: string; body?: string }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle}) scale(${px(size / 20)})`}>
      {[1, -1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <path d="M.6 0C3-9 13-12 15.5-7C17-3 9 1.5 .6 1Z" fill={wing} />
          <path d="M.6 1C7 1 12 4 10 8.5C8 12 2 8 .6 2Z" fill={wing} />
          <path d="M3-1.5C5-6 11-8 12.5-5.5C13-3.5 8-.8 3-1.5Z" fill={inner} />
        </g>
      ))}
      <path d="M0-4V7" stroke={body} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M0-4q-1.5-4-4-5M0-4q1.5-4 4-5" stroke={body} strokeWidth=".9" strokeLinecap="round" fill="none" />
    </g>
  )
}

/** Round Christmas bauble with a cap, band and pearls, hung on a thread. */
export function Bauble({ cx, cy, r, from, tone, band, className }: { cx: number; cy: number; r: number; from?: number; tone: string; band: string; className?: string }) {
  return (
    <g className={className}>
      {from !== undefined && <path d={`M${cx} ${from}V${px(cy - r)}`} stroke={band} strokeWidth="1" />}
      <rect x={px(cx - r * 0.22)} y={px(cy - r * 1.24)} width={px(r * 0.44)} height={px(r * 0.34)} rx={px(r * 0.08)} fill={band} />
      <circle cx={cx} cy={cy} r={r} fill={tone} />
      <path d={`M${px(cx - r * 0.97)} ${px(cy - r * 0.22)}Q${cx} ${px(cy + r * 0.16)} ${px(cx + r * 0.97)} ${px(cy - r * 0.22)}V${px(cy + r * 0.24)}Q${cx} ${px(cy + r * 0.62)} ${px(cx - r * 0.97)} ${px(cy + r * 0.24)}Z`} fill={band} />
      <path d={dots([-0.6, -0.3, 0, 0.3, 0.6].map((k) => ({ x: px(cx + r * k), y: px(cy + r * (0.2 - k * k * 0.42)) })), r * 0.08)} fill={tone} />
    </g>
  )
}
