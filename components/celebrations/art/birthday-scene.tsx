import { Balloon, Butterfly, Leaf, Peony, TONE, dots, px } from './shared'

const arch = (inset: number) => {
  const r = 180 - inset
  return `M${inset} 440V${180}A${r} ${r} 0 0 1 ${360 - inset} 180V440Z`
}

/** Scalloped piping along the lower edge of a tier. */
const pearls = (x: number, w: number, y: number, r: number) => {
  const count = Math.round(w / (r * 2.1))
  const gap = w / count
  return dots(Array.from({ length: count + 1 }, (_, i) => ({ x: px(x + i * gap), y })), r)
}

const swags = (x: number, w: number, y: number, count: number, depth: number) => {
  const s = w / count
  return Array.from({ length: count }, (_, i) => `M${px(x + i * s)} ${y}q${px(s / 2)} ${depth * 2} ${px(s)} 0`).join('')
}

const drip = (x: number, w: number, y: number) => {
  const falls = [15, 9, 20, 12, 24, 10, 17, 13]
  const s = w / falls.length
  return `M${x} ${y}${falls.map((f) => `v${f}a${px(s / 2)} ${px(s / 2)} 0 0 0 ${px(s)} 0v${-f}`).join('')}Z`
}

export function Candle({ x, y, height = 30, tone, delay = 0, flame = TONE.white, rim = TONE.orchid }: { x: number; y: number; height?: number; tone: string; delay?: number; flame?: string; rim?: string }) {
  return (
    <g>
      <rect x={x - 3} y={y - height} width="6" height={height} rx="1.5" fill={tone} />
      <path d={`M${x - 3} ${y - height + 9}l6-5M${x - 3} ${y - height + 18}l6-5M${x - 3} ${y - height + 27}l6-5`} stroke={TONE.white} strokeWidth="1.6" />
      <path d={`M${x} ${y - height}v-5`} stroke={TONE.night} strokeWidth="1.2" />
      <path
        d={`M${x} ${y - height - 21}c6 8 6.5 12 4 15.5a5 5 0 0 1-8 0c-2.5-3.5-2-7.5 4-15.5Z`}
        fill={flame}
        stroke={rim}
        strokeWidth="1.8"
        strokeLinejoin="round"
        className="recap-flicker"
        style={{ animationDelay: `${delay}s` }}
      />
    </g>
  )
}

const FLAGS = Array.from({ length: 9 }, (_, i) => {
  const t = (i + 0.5) / 9
  const x = 10 + t * 340
  const y = 96 + Math.sin(t * Math.PI) * 26
  return { x: px(x), y: px(y), tone: [TONE.brand, TONE.orchid, TONE.night][i % 3] }
})

/** Birthday table: a three-tier cake with peonies under arches and balloons. */
export function BirthdayScene({ className = 'h-full w-full' }: { className?: string }) {
  return (
    <svg viewBox="0 0 360 440" preserveAspectRatio="xMidYMax slice" className={className} aria-hidden="true">
      <rect width="360" height="440" fill={TONE.ivory} />
      <path d={arch(26)} fill={TONE.mist} />
      <path d={arch(56)} fill={TONE.lilac} />
      <path d={arch(56)} fill="none" stroke={TONE.white} strokeWidth="2" />
      <path d={arch(68)} fill="none" stroke={TONE.white} strokeWidth="1.2" strokeDasharray="1 7" strokeLinecap="round" />

      <path d="M4 92Q180 152 356 92" stroke={TONE.night} strokeWidth="1.4" fill="none" />
      {FLAGS.map((f) => (
        <path key={f.x} d={`M${px(f.x - 12)} ${px(f.y - 1)}h24l-12 25Z`} fill={f.tone} />
      ))}

      <Balloon cx={48} cy={190} r={27} tone={TONE.brand} string={170} lean={10} delay={0.4} />
      <Balloon cx={92} cy={222} r={20} tone={TONE.white} shine={TONE.lilac} string={140} lean={-12} delay={1.1} stringTone={TONE.white} />
      <Balloon cx={26} cy={252} r={19} tone={TONE.orchid} string={110} lean={8} delay={0} />
      <Balloon cx={316} cy={176} r={26} tone={TONE.night} shine={TONE.orchid} string={180} lean={-10} delay={0.8} />
      <Balloon cx={272} cy={218} r={20} tone={TONE.orchid} string={140} lean={10} delay={0.2} stringTone={TONE.white} />
      <Balloon cx={338} cy={244} r={19} tone={TONE.brand} string={110} lean={-8} delay={1.4} />

      {/* Table */}
      <path d="M-10 404H370V450H-10Z" fill={TONE.night} />
      <path d={`${swags(-6, 372, 404, 12, 9)}V404Z`} fill={TONE.brand} />
      <path d={pearls(-6, 372, 404, 3)} fill={TONE.white} />

      {/* Stand */}
      <path d="M160 386h40l10 20h-60Z" fill={TONE.orchid} />
      <rect x="72" y="378" width="216" height="9" rx="4.5" fill={TONE.night} />

      {/* Bottom tier */}
      <path d="M86 316h188v62H86Z" fill={TONE.brand} />
      <path d={swags(86, 188, 324, 6, 12)} stroke={TONE.white} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d={swags(86, 188, 324, 6, 17)} stroke={TONE.lilac} strokeWidth="1.2" fill="none" />
      <path d={dots(Array.from({ length: 7 }, (_, i) => ({ x: px(86 + i * (188 / 6)), y: 325 })), 3.6)} fill={TONE.white} />
      <path d={pearls(88, 184, 376, 4.6)} fill={TONE.ivory} />
      {/* Middle tier */}
      <path d="M112 262h136v54H112Z" fill={TONE.white} />
      <path d={Array.from({ length: 16 }, (_, i) => `M${120 + i * 8} 266v44`).join('')} stroke={TONE.lilac} strokeWidth="2" />
      <path d={pearls(114, 132, 314, 4)} fill={TONE.orchid} />
      {/* Top tier with dripping icing */}
      <path d="M136 212h88v50h-88Z" fill={TONE.plum} />
      <path d={drip(136, 88, 212)} fill={TONE.white} />
      <path d="M134 208h92a3 3 0 0 1 3 3v4h-98v-4a3 3 0 0 1 3-3Z" fill={TONE.white} />
      <path d={pearls(138, 84, 260, 3.6)} fill={TONE.lilac} />

      <Candle x={150} y={209} height={27} tone={TONE.brand} />
      <Candle x={165} y={209} height={33} tone={TONE.orchid} delay={0.3} />
      <Candle x={180} y={209} height={38} tone={TONE.night} delay={0.12} />
      <Candle x={195} y={209} height={33} tone={TONE.orchid} delay={0.42} />
      <Candle x={210} y={209} height={27} tone={TONE.brand} delay={0.22} />

      {/* Peonies tumbling down the tiers */}
      <Leaf x={226} y={268} length={34} angle={-38} tone={TONE.night} />
      <Leaf x={238} y={284} length={34} angle={12} tone={TONE.plum} />
      <Peony cx={226} cy={264} r={19} />
      <Peony cx={250} cy={290} r={15} tones={[TONE.night, TONE.brand, TONE.lilac]} line={TONE.ivory} turn={14} />
      <Leaf x={106} y={320} length={36} angle={-160} tone={TONE.night} />
      <Leaf x={116} y={304} length={30} angle={-128} tone={TONE.plum} />
      <Peony cx={108} cy={318} r={22} tones={[TONE.night, TONE.orchid, TONE.mist]} line={TONE.ivory} turn={8} />
      <Peony cx={136} cy={304} r={14} turn={20} />
      <Leaf x={276} y={372} length={38} angle={-28} tone={TONE.night} />
      <Leaf x={262} y={390} length={34} angle={24} tone={TONE.orchid} />
      <Peony cx={262} cy={372} r={24} tones={[TONE.lilac, TONE.ivory, TONE.lilac]} turn={5} />
      <Peony cx={290} cy={390} r={16} tones={[TONE.brand, TONE.orchid, TONE.mist]} line={TONE.ivory} />
      <Leaf x={82} y={390} length={36} angle={196} tone={TONE.orchid} />
      <Peony cx={88} cy={388} r={18} tones={[TONE.orchid, TONE.lilac, TONE.white]} turn={12} />

      <Butterfly x={122} y={162} size={20} angle={-18} />
      <Butterfly x={246} y={156} size={15} angle={22} wing={TONE.night} inner={TONE.orchid} />
    </svg>
  )
}

/** Wide birthday view behind the cards: nested arches, bunting, balloons. */
export function BirthdayBackdrop({ bunting = true }: { bunting?: boolean }) {
  const flags = Array.from({ length: 30 }, (_, i) => {
    const x = i * 49 + 10
    const t = (x % 480) / 480
    return { x, y: px(70 + Math.sin(t * Math.PI) * 44), tone: [TONE.night, TONE.lilac, TONE.orchid, TONE.ivory][i % 4] }
  })
  return (
    <>
      <svg viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
        {[640, 520, 400, 280].map((r, i) => (
          <path key={r} d={`M${720 - r} 900V${r + 90}A${r} ${r} 0 0 1 ${720 + r} ${r + 90}V900Z`} fill={i % 2 ? TONE.brand : '#83359A'} />
        ))}
      </svg>
      {bunting && (
      <svg viewBox="0 0 1440 200" preserveAspectRatio="xMidYMin slice" className="absolute inset-x-0 top-[58px] h-[130px] w-full sm:h-[200px]">
        <path d="M0 68Q240 158 480 68Q720 158 960 68Q1200 158 1440 68" stroke={TONE.ivory} strokeWidth="1.6" fill="none" />
        {flags.map((f) => (
          <path key={f.x} d={`M${f.x} ${f.y}h30l-15 34Z`} fill={f.tone} />
        ))}
      </svg>
      )}
      <svg viewBox="0 0 360 520" className="absolute bottom-0 left-[3%] hidden h-[64%] lg:block">
        <Balloon cx={120} cy={120} r={56} tone={TONE.ivory} shine={TONE.white} string={400} lean={20} stringTone={TONE.lilac} />
        <Balloon cx={210} cy={190} r={42} tone={TONE.night} shine={TONE.orchid} string={330} lean={-30} stringTone={TONE.lilac} delay={0.6} />
        <Balloon cx={62} cy={236} r={38} tone={TONE.orchid} shine={TONE.ivory} string={290} lean={30} stringTone={TONE.lilac} delay={1.2} />
      </svg>
      <svg viewBox="0 0 360 520" className="absolute bottom-0 right-[3%] hidden h-[64%] lg:block">
        <Balloon cx={230} cy={130} r={54} tone={TONE.night} shine={TONE.orchid} string={400} lean={-20} stringTone={TONE.lilac} delay={0.3} />
        <Balloon cx={140} cy={204} r={40} tone={TONE.lilac} shine={TONE.white} string={320} lean={30} stringTone={TONE.lilac} delay={0.9} />
        <Balloon cx={300} cy={246} r={38} tone={TONE.ivory} shine={TONE.white} string={280} lean={-30} stringTone={TONE.lilac} delay={1.5} />
      </svg>
    </>
  )
}
