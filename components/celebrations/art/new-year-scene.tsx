import { NewYearSkyline } from '@/components/shared/festive-patterns'
import { Firework, TONE, dots, polar, px } from './shared'

const PYLON_X = 252
const PYLON_TOP = 172
const deckY = (x: number) => px(326 - Math.sin(((x + 20) / 400) * Math.PI) * 12)

const FAR_TOWERS: Array<[x: number, w: number, h: number]> = [
  [-6, 30, 62], [26, 22, 92], [50, 30, 54], [82, 18, 110], [102, 32, 72], [136, 24, 48],
  [162, 26, 84], [190, 20, 58], [282, 24, 70], [308, 30, 98], [340, 26, 60],
]
const NEAR_TOWERS: Array<[x: number, w: number, h: number]> = [
  [8, 24, 44], [36, 30, 70], [70, 22, 38], [118, 26, 56], [148, 30, 34], [296, 26, 42], [326, 34, 66],
]
const BASE = 338

function windows(towers: Array<[number, number, number]>, keep: number) {
  let d = ''
  towers.forEach(([x, w, h], t) => {
    for (let wy = BASE - h + 7; wy < BASE - 22; wy += 8) {
      for (let wx = x + 5; wx < x + w - 4; wx += 6) {
        if ((wx * 7 + wy * 3 + t) % 5 < keep) d += `M${wx} ${wy}h2.6v3.4h-2.6Z`
      }
    }
  })
  return d
}

const STAYS = Array.from({ length: 11 }, (_, i) => {
  const reach = 22 + i * 13.5
  const top = PYLON_TOP + 34 - i * 2.8
  const left = PYLON_X - reach
  const right = PYLON_X + reach
  return `M${PYLON_X} ${px(top)}L${px(left)} ${deckY(left)}M${PYLON_X} ${px(top)}L${px(right)} ${deckY(right)}`
}).join('')

const LAMPS = Array.from({ length: 19 }, (_, i) => ({ x: i * 20, y: px(deckY(i * 20) - 9) }))

// Light on the lagoon: short dashes that widen towards the viewer.
const ripples = (cx: number, spread: number, seed: number) =>
  Array.from({ length: 12 }, (_, i) => {
    const y = 350 + i * 7.4
    const w = 8 + ((i * 17 + seed) % 23) + i * spread
    const shift = ((i * 13 + seed) % 15) - 7
    return `M${px(cx - w / 2 + shift)} ${px(y)}h${px(w)}`
  }).join('')

const STARS = [
  [34, 78], [62, 34], [96, 22], [212, 34], [238, 78], [322, 92], [342, 150], [20, 162], [44, 214], [212, 208], [186, 238], [334, 214], [300, 40], [276, 118],
].map(([x, y]) => ({ x, y }))

function Palm({ x, y, scale, flip = 1 }: { x: number; y: number; scale: number; flip?: number }) {
  const fronds = [-196, -166, -138, -108, -76, -44, -14, 12]
  return (
    <g transform={`translate(${x} ${y}) scale(${scale * flip} ${scale})`} fill={TONE.ink}>
      <path d="M-4 120Q-2 50 14 0L19 2Q8 54 7 120Z" />
      {fronds.map((a) => (
        <path key={a} d={a < -92 ? 'M0 0Q34 26 68 -6Q38 8 0 -5Z' : 'M0 0Q34 -26 68 6Q38 -8 0 5Z'} transform={`translate(16 0) rotate(${a})`} />
      ))}
      <circle cx="13" cy="5" r="4" />
      <circle cx="20" cy="6" r="4" />
    </g>
  )
}

/** New Year over the lagoon: fireworks above Lagos and the Lekki-Ikoyi bridge. */
export function NewYearScene({ className = 'h-full w-full' }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 440" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true">
      <rect width="360" height="440" fill={TONE.night} />
      <circle cx="146" cy="150" r="176" fill="#4A1758" />
      <circle cx="146" cy="150" r="124" fill={TONE.plum} />
      <path d={dots(STARS, 1.1)} fill={TONE.mist} />

      <Firework cx={146} cy={136} r={92} rays={36} />
      <Firework cx={286} cy={96} r={42} rays={22} tone={TONE.lilac} soft={TONE.orchid} delay={0.35} />
      <Firework cx={46} cy={236} r={30} rays={18} tone={TONE.mist} soft={TONE.orchid} delay={0.55} loop />
      <Firework cx={326} cy={186} r={24} rays={16} tone={TONE.white} soft={TONE.lilac} delay={1.4} loop />

      {FAR_TOWERS.map(([x, w, h]) => (
        <rect key={x} x={x} y={BASE - h} width={w} height={h} fill={TONE.brand} />
      ))}
      <path d={`M35 ${BASE - 92}v-16M91 ${BASE - 110}v-24M323 ${BASE - 98}v-18`} stroke={TONE.brand} strokeWidth="2.5" />
      <path d={windows(FAR_TOWERS, 2)} fill={TONE.lilac} fillOpacity=".7" />
      {NEAR_TOWERS.map(([x, w, h]) => (
        <rect key={x} x={x} y={BASE - h} width={w} height={h} fill={TONE.night} />
      ))}
      <path d={windows(NEAR_TOWERS, 3)} fill={TONE.ivory} />

      <rect y={BASE} width="360" height="110" fill="#4A1758" />
      <path d={`M0 ${BASE}H360`} stroke={TONE.lilac} strokeOpacity=".5" />
      <path d={ripples(146, 7, 5)} stroke={TONE.lilac} strokeWidth="2" strokeLinecap="round" />
      <path d={ripples(142, 2.5, 11)} stroke={TONE.white} strokeWidth="2" strokeLinecap="round" />
      <path d={ripples(PYLON_X, 1.2, 3)} stroke={TONE.orchid} strokeWidth="2" strokeLinecap="round" />

      {/* Lekki-Ikoyi bridge: one mast, two fans of stays */}
      <path d={STAYS} stroke={TONE.white} strokeWidth=".9" strokeOpacity=".9" fill="none" pathLength={1} className="recap-draw" />
      <path
        d={`M${PYLON_X - 2.5} ${PYLON_TOP}h5L${PYLON_X + 4} 214L${PYLON_X + 14} 316L${PYLON_X + 9} 352h-5L${PYLON_X + 8} 316L${PYLON_X} 232L${PYLON_X - 8} 316L${PYLON_X - 4} 352h-5L${PYLON_X - 14} 316L${PYLON_X - 4} 214Z`}
        fill={TONE.white}
      />
      <path d={`M${PYLON_X} ${PYLON_TOP}v-12`} stroke={TONE.white} strokeWidth="1.4" />
      <circle cx={PYLON_X} cy={PYLON_TOP - 13} r="2.6" fill={TONE.lilac} />
      {[40, 96, 152, 338].map((x) => (
        <rect key={x} x={x} y={deckY(x)} width="6" height={px(352 - deckY(x))} fill={TONE.mist} />
      ))}
      <path d={`M-10 ${deckY(-10)}Q180 ${px(301)} 370 ${deckY(370)}V${px(deckY(370) + 7)}Q180 ${px(309)} -10 ${px(deckY(-10) + 7)}Z`} fill={TONE.white} />
      <path d={dots(LAMPS, 1.7)} fill={TONE.ivory} />
      <path d={LAMPS.map((l) => `M${l.x} ${l.y}v9`).join('')} stroke={TONE.mist} strokeWidth=".8" />

      {/* Canoe on the lagoon */}
      <g transform="translate(70 396)" fill={TONE.ink}>
        <path d="M-34-3Q0 11 40-6Q30 11 2 11Q-24 11-34-3Z" />
        <path d="M-6 3L-3-13Q0-18 4-13L8 3Z" />
        <circle cx="1" cy="-20" r="4.2" />
        <path d="M4-11L17-3" stroke={TONE.ink} strokeWidth="3" strokeLinecap="round" />
        <path d="M12-24L24 17" stroke={TONE.ink} strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <Palm x={318} y={330} scale={1.05} />
    </svg>
  )
}

/** Wide night view for the page behind the cards. */
export function NewYearBackdrop({ quiet = false }: { quiet?: boolean }) {
  const towers = Array.from({ length: 34 }, (_, i) => ({
    x: i * 43 - 20,
    w: 26 + ((i * 11) % 16),
    h: 34 + ((i * 37) % 74),
  }))
  const pylon = 250
  const deck = 214
  const fan = (x: number) =>
    Array.from({ length: 15 }, (_, i) => {
      const reach = 24 + i * 15
      return `M${x} ${56 + (14 - i) * 3}L${x - reach} ${deck}M${x} ${56 + (14 - i) * 3}L${x + reach} ${deck}`
    }).join('')
  const lit = towers
    .flatMap((t, k) =>
      Array.from({ length: 24 }, (_, i) => ({ x: t.x + 6 + (i % 3) * 8, y: 252 - t.h + 9 + Math.floor(i / 3) * 10, k: k + i * 3 })),
    )
    .filter((p) => p.y < 200 && p.k % 4 < 2)
    .map((p) => `M${p.x} ${p.y}h3v4h-3Z`)
    .join('')
  return (
    <>
      {/* Phones: only the skyline shows under the card */}
      <div className={`absolute inset-x-0 bottom-[40px] h-[92px] overflow-hidden sm:hidden ${quiet ? '[@media(max-height:739px)]:hidden' : ''}`}>
        <NewYearSkyline height={92} />
      </div>
      <div className="absolute inset-x-0 bottom-0 h-[40px] bg-[#3E104B] sm:hidden" />
      <svg viewBox="0 40 1440 260" preserveAspectRatio="xMidYMax slice" className="absolute inset-x-0 bottom-0 hidden h-[200px] w-full sm:block [@media(max-height:500px)]:!hidden">
        {towers.map((t) => (
          <rect key={t.x} x={t.x} y={252 - t.h} width={t.w} height={t.h} fill={TONE.plum} />
        ))}
        <path d={lit} fill={TONE.lilac} fillOpacity=".6" />
        <rect y="244" width="1440" height="56" fill={TONE.night} />
        <path d="M0 244H1440" stroke={TONE.lilac} strokeOpacity=".5" />
        {[pylon, 1440 - pylon].map((x) => (
          <g key={x}>
            <path d={fan(x)} stroke={TONE.ivory} strokeOpacity=".75" fill="none" />
            <path d={`M${x - 3} 44h6l2 50 12 118-4 40h-6l3-40-10-96-10 96 3 40h-6l-4-40 12-118Z`} fill={TONE.ivory} />
          </g>
        ))}
        <rect y={deck} width="1440" height="7" fill={TONE.ivory} />
        <path d={dots(Array.from({ length: 48 }, (_, i) => ({ x: i * 30 + 14, y: deck - 9 })), 2)} fill={TONE.mist} />
        <path
          d={Array.from({ length: 40 }, (_, i) => `M${(i * 97) % 1440} ${252 + ((i * 7) % 12)}h${18 + ((i * 13) % 34)}`).join('')}
          stroke={TONE.orchid}
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <svg viewBox="0 0 1440 480" preserveAspectRatio="xMidYMin slice" className="absolute inset-x-0 top-0 hidden h-[62%] w-full sm:block">
        <Firework cx={190} cy={190} r={104} rays={36} tone={TONE.ivory} soft={TONE.lilac} />
        <Firework cx={1262} cy={170} r={92} rays={34} tone={TONE.ivory} soft={TONE.lilac} delay={0.3} />
        <Firework cx={372} cy={92} r={46} rays={22} tone={TONE.lilac} soft={TONE.orchid} delay={0.8} loop />
        <Firework cx={1070} cy={96} r={50} rays={22} tone={TONE.lilac} soft={TONE.orchid} delay={1.6} loop />
        <path d={dots(Array.from({ length: 30 }, (_, i) => polar(720, 160, 420 + ((i * 61) % 280), i * 41)), 1.6)} fill={TONE.mist} />
      </svg>
    </>
  )
}
