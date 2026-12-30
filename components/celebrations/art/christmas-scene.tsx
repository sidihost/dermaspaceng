import { Bauble, Butterfly, TONE, dots, px } from './shared'

// Boughs from the bottom up: half width, top and lower edge.
const BOUGHS: Array<[half: number, top: number, bottom: number]> = [
  [104, 268, 372], [88, 226, 322], [70, 186, 272], [52, 150, 224], [34, 118, 178],
]

const bough = ([half, top, bottom]: [number, number, number]) => {
  const scallops = 6
  const s = (half * 2) / scallops
  const edge = Array.from({ length: scallops }, () => `a${px(s / 2)} ${px(s * 0.42)} 0 0 1 ${px(-s)} 0`).join('')
  return `M180 ${top}Q${px(180 + half * 0.45)} ${px(bottom - (bottom - top) * 0.3)} ${180 + half} ${bottom}${edge}Q${px(180 - half * 0.45)} ${px(bottom - (bottom - top) * 0.3)} 180 ${top}Z`
}

/** Snow resting on the scalloped edge of a bough. */
const snowEdge = ([half, , bottom]: [number, number, number]) => {
  const s = (half * 2) / 6
  return `M${180 + half} ${bottom}${Array.from({ length: 6 }, () => `a${px(s / 2)} ${px(s * 0.42)} 0 0 1 ${px(-s)} 0`).join('')}`
}

const strand = ([half, top, bottom]: [number, number, number]) => {
  const y = top + (bottom - top) * 0.62
  const w = half * 0.62
  return Array.from({ length: 11 }, (_, i) => {
    const t = i / 10
    return { x: px(180 - w + t * w * 2), y: px(y + Math.sin(t * Math.PI) * 12) }
  })
}

const SNOW = Array.from({ length: 46 }, (_, i) => ({ x: (i * 83) % 360, y: (i * 131) % 440 }))

function Pine({ x, y, h, tone, snow }: { x: number; y: number; h: number; tone: string; snow: string }) {
  const w = h * 0.46
  const layers = [0, 1, 2].map((i) => {
    const top = y - h + i * h * 0.24
    const half = (w / 2) * (0.5 + i * 0.25)
    return `M${x} ${px(top)}L${px(x + half)} ${px(top + h * 0.42)}H${px(x - half)}Z`
  })
  return (
    <g>
      <path d={layers.join('')} fill={tone} />
      <path d={`M${x} ${px(y - h)}l${px(w * 0.13)} ${px(h * 0.22)}q${px(-w * 0.13)} ${px(-h * 0.05)} ${px(-w * 0.26)} 0Z`} fill={snow} />
      <rect x={x - 2} y={px(y - h * 0.12)} width="4" height={px(h * 0.14)} fill={tone} />
    </g>
  )
}

export function Gift({ x, y, w, h, tone, ribbon, lid }: { x: number; y: number; w: number; h: number; tone: string; ribbon: string; lid: string }) {
  const c = x + w / 2
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={tone} />
      <rect x={x - 3} y={y - 2} width={w + 6} height={px(h * 0.26)} rx="1.5" fill={lid} />
      <rect x={px(c - w * 0.08)} y={y - 2} width={px(w * 0.16)} height={h + 2} fill={ribbon} />
      <path d={`M${c} ${y - 2}c${px(-w * 0.1)} ${px(-w * 0.34)} ${px(-w * 0.42)} ${px(-w * 0.32)} ${px(-w * 0.34)} ${px(-w * 0.1)}q${px(w * 0.06)} ${px(w * 0.1)} ${px(w * 0.34)} ${px(w * 0.1)}c${px(w * 0.1)} ${px(-w * 0.34)} ${px(w * 0.42)} ${px(-w * 0.32)} ${px(w * 0.34)} ${px(-w * 0.1)}q${px(-w * 0.06)} ${px(w * 0.1)} ${px(-w * 0.34)} ${px(w * 0.1)}`} fill="none" stroke={ribbon} strokeWidth={px(Math.max(2.4, w * 0.07))} strokeLinejoin="round" />
    </g>
  )
}

/** A dressed tree in front of a full moon, presents in the snow. */
export function ChristmasScene({ className = 'h-full w-full' }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 440" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true">
      <rect width="360" height="440" fill={TONE.plum} />
      <circle cx="180" cy="220" r="172" fill="#652377" />
      <circle cx="180" cy="220" r="140" fill={TONE.lilac} />
      <circle cx="180" cy="220" r="128" fill={TONE.ivory} />
      <circle cx="112" cy="176" r="12" fill={TONE.mist} />
      <circle cx="262" cy="214" r="17" fill={TONE.mist} />
      <circle cx="246" cy="138" r="8" fill={TONE.mist} />

      <Bauble cx={52} cy={136} r={17} from={0} tone={TONE.ivory} band={TONE.orchid} className="christmas-sway-a" />
      <Bauble cx={92} cy={74} r={12} from={0} tone={TONE.orchid} band={TONE.ivory} className="christmas-sway-b" />
      <Bauble cx={308} cy={122} r={17} from={0} tone={TONE.orchid} band={TONE.ivory} className="christmas-sway-b" />
      <Bauble cx={264} cy={62} r={11} from={0} tone={TONE.ivory} band={TONE.orchid} className="christmas-sway-a" />

      <Pine x={28} y={362} h={96} tone={TONE.night} snow={TONE.mist} />
      <Pine x={66} y={372} h={66} tone={TONE.brand} snow={TONE.white} />
      <Pine x={334} y={360} h={104} tone={TONE.night} snow={TONE.mist} />
      <Pine x={296} y={372} h={62} tone={TONE.brand} snow={TONE.white} />
      <path d="M-10 366Q80 338 180 360T370 352V450H-10Z" fill={TONE.mist} />

      <rect x="169" y="366" width="22" height="26" fill={TONE.ink} />
      {BOUGHS.map((b, i) => (
        <g key={b[0]}>
          <path d={bough(b)} fill={i % 2 ? TONE.plum : TONE.night} />
          <path d={snowEdge(b)} stroke={TONE.white} strokeWidth="4" strokeLinecap="round" fill="none" />
          <path d={dots(strand(b), 2.5)} fill={TONE.lilac} />
        </g>
      ))}
      {([
        [128, 356, 8, TONE.white], [162, 348, 7, TONE.orchid], [214, 352, 8, TONE.lilac], [250, 354, 6, TONE.white],
        [140, 304, 7, TONE.orchid], [186, 300, 8, TONE.white], [228, 306, 7, TONE.orchid],
        [154, 256, 7, TONE.white], [204, 254, 7, TONE.lilac], [168, 208, 6, TONE.lilac], [198, 210, 6, TONE.white], [181, 166, 5, TONE.orchid],
      ] as const).map(([cx, cy, r, tone], i) => (
        <g key={`${cx}-${cy}`} className="christmas-twinkle" style={{ animationDelay: `${(i % 5) * 0.4}s` }}>
          <circle cx={cx} cy={cy} r={r} fill={tone} />
          <path d={`M${px(cx - r * 0.5)} ${px(cy - r * 0.1)}a${px(r * 0.55)} ${px(r * 0.55)} 0 0 1 ${px(r * 0.5)} ${px(-r * 0.45)}`} stroke={tone === TONE.white ? TONE.lilac : TONE.white} strokeWidth="1.3" strokeLinecap="round" fill="none" />
        </g>
      ))}
      {/* Winged topper, from the Dermaspace mark */}
      <Butterfly x={180} y={104} size={30} wing={TONE.brand} inner={TONE.lilac} body={TONE.night} />

      <path d="M-10 400Q90 370 196 394T370 384V450H-10Z" fill={TONE.white} />
      <Gift x={92} y={372} w={40} h={34} tone={TONE.brand} ribbon={TONE.white} lid={TONE.plum} />
      <Gift x={124} y={386} w={28} h={24} tone={TONE.lilac} ribbon={TONE.night} lid={TONE.orchid} />
      <Gift x={224} y={368} w={46} h={42} tone={TONE.night} ribbon={TONE.lilac} lid={TONE.brand} />
      <Gift x={204} y={390} w={26} h={22} tone={TONE.orchid} ribbon={TONE.white} lid={TONE.brand} />

      <g className="recap-snow">
        <path d={dots(SNOW, 1.9)} fill={TONE.white} />
        <path d={dots(SNOW.map((s) => ({ x: s.x, y: s.y - 440 })), 1.9)} fill={TONE.white} />
      </g>
    </svg>
  )
}
