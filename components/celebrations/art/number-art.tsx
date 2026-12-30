import type { CelebrationOccasion } from '@/lib/celebrations'
import { Candle } from './birthday-scene'
import { Gift } from './christmas-scene'
import { Bauble, Firework, Leaf, Peony, TONE, dots, polar, px } from './shared'

const GOLDEN_ANGLE = 137.508

/**
 * One mark for every day with us (up to 400), set around the number: a
 * firework for New Year, a dahlia for birthdays, a wreath for Christmas.
 * The centre of the 320 box stays empty for the number.
 */
export function DaysArt({ occasion, days, className = 'h-full w-full' }: { occasion: CelebrationOccasion; days: number; className?: string }) {
  const count = Math.min(400, Math.max(48, days))
  const inner = occasion === 'christmas' ? 88 : 66
  const outer = occasion === 'christmas' ? 142 : 150
  const marks = Array.from({ length: count }, (_, i) => {
    const t = (i + 0.5) / count
    return { t, r: Math.sqrt(inner * inner + (outer * outer - inner * inner) * t), a: (i * GOLDEN_ANGLE) % 360 }
  })
  const rings = Array.from({ length: 8 }, (_, k) => marks.filter((m) => Math.min(7, Math.floor(m.t * 8)) === k))
  const tones =
    occasion === 'birthday'
      ? [TONE.brand, TONE.brand, TONE.orchid, TONE.orchid, TONE.lilac, TONE.lilac, TONE.ivory, TONE.white]
      : occasion === 'christmas'
        ? [TONE.brand, TONE.orchid, TONE.lilac, TONE.orchid, TONE.ivory, TONE.orchid, TONE.lilac, TONE.orchid]
        : [TONE.orchid, TONE.orchid, TONE.lilac, TONE.lilac, TONE.mist, TONE.ivory, TONE.white, TONE.white]

  return (
    <svg viewBox="6 6 308 308" className={className} aria-hidden="true">
      {rings.map((ring, k) => (
        <g key={k} className="recap-bloom" style={{ animationDelay: `${0.05 + k * 0.07}s` }}>
          {occasion === 'new-year' && (
            <>
              <path
                d={ring
                  .map((m) => {
                    const a = polar(160, 160, m.r - 5 - m.t * 24, m.a)
                    const b = polar(160, 160, m.r, m.a)
                    return `M${a.x} ${a.y}L${b.x} ${b.y}`
                  })
                  .join('')}
                stroke={tones[k]}
                strokeWidth={px(0.8 + k * 0.1)}
                strokeLinecap="round"
              />
              <path d={dots(ring.map((m) => polar(160, 160, m.r, m.a)), 1.3 + k * 0.22)} fill={tones[k]} />
            </>
          )}
          {occasion !== 'new-year' &&
            ring.map((m) => {
              const p = polar(160, 160, m.r, m.a)
              const long = occasion === 'birthday' ? 5 + m.t * 8 : 9
              const wide = occasion === 'birthday' ? 2.2 + m.t * 3 : 3.2
              const turn = occasion === 'birthday' ? m.a : m.a + 62 + ((Math.round(m.a) * 7) % 50)
              return (
                <ellipse key={m.a} cx={p.x} cy={p.y} rx={px(long)} ry={px(wide)} fill={tones[k]} transform={`rotate(${px(turn)} ${p.x} ${p.y})`} />
              )
            })}
        </g>
      ))}
      {occasion === 'christmas' && (
        <>
          <path d={dots(Array.from({ length: 18 }, (_, i) => polar(160, 160, 104 + ((i * 17) % 26), i * 20 + 6)), 4.4)} fill={TONE.white} />
          <path d="M160 262c-34-26-62-14-50 8c8 14 32 10 50-8c18 18 42 22 50 8c12-22-16-34-50-8l-20 44M160 262l20 44" fill="none" stroke={TONE.white} strokeWidth="6" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx="160" cy="262" r="8" fill={TONE.white} />
        </>
      )}
    </svg>
  )
}

/**
 * The visits picture: one candle, firework or bauble for each visit (up to
 * nine), above a cake, launch barge or gift that carries the total.
 */
export function VisitsArt({ occasion, visits, className = 'h-full w-full' }: { occasion: CelebrationOccasion; visits: number; className?: string }) {
  const n = Math.min(9, Math.max(1, visits))
  const slots = Array.from({ length: n }, (_, i) => (n === 1 ? 0 : (i / (n - 1)) * 2 - 1))
  const total = (y: number, fill: string) => (
    <text x="150" y={y} textAnchor="middle" fontSize={visits > 99 ? 36 : 48} fontWeight="700" fill={fill} className="font-serif lining-nums">
      {visits}
    </text>
  )

  if (occasion === 'birthday') {
    const spread = Math.min(84, n * 13)
    return (
      <svg viewBox="10 0 280 190" className={className} aria-hidden="true">
        <path d="M34 190V150A116 116 0 0 1 266 150V190Z" fill={TONE.ivory} />
        {slots.map((k, i) => (
          <Candle key={i} x={px(150 + k * spread)} y={86} height={px(34 - Math.abs(k) * 6)} tone={i % 2 ? TONE.orchid : TONE.brand} delay={i * 0.13} />
        ))}
        <rect x="46" y="84" width="208" height="92" rx="6" fill={TONE.brand} />
        <path d={`M46 98V90a6 6 0 0 1 6-6h196a6 6 0 0 1 6 6v8${[13, 20, 9, 17, 11, 22, 10, 16].map((f) => `v${f}a13 13 0 0 1-26 0v${-f}`).join('')}Z`} fill={TONE.lilac} />
        <rect x="30" y="176" width="240" height="8" rx="4" fill={TONE.night} />
        <path d={dots(Array.from({ length: 21 }, (_, i) => ({ x: 50 + i * 10, y: 173 })), 4)} fill={TONE.ivory} />
        {total(158, TONE.white)}
        <Leaf x={250} y={164} length={30} angle={-30} tone={TONE.night} />
        <Peony cx={248} cy={164} r={19} />
        <Leaf x={52} y={166} length={28} angle={205} tone={TONE.night} />
        <Peony cx={52} cy={166} r={15} tones={[TONE.night, TONE.orchid, TONE.mist]} line={TONE.ivory} />
      </svg>
    )
  }

  if (occasion === 'christmas') {
    const spread = Math.min(122, 34 + n * 12)
    return (
      <svg viewBox="10 0 280 190" className={className} aria-hidden="true">
        <path d="M0 10Q150 44 300 10" stroke={TONE.plum} strokeWidth="3" fill="none" />
        {Array.from({ length: 31 }, (_, i) => {
          const x = i * 10
          const y = px(10 + Math.sin((x / 300) * Math.PI) * 17)
          return <Leaf key={i} x={x} y={y} length={13} angle={i % 2 ? 24 : 66} tone={i % 3 ? TONE.brand : TONE.orchid} />
        })}
        {slots.map((k, i) => {
          const x = px(150 + k * spread)
          return <Bauble key={i} cx={x} cy={i % 2 ? 72 : 56} r={n > 6 ? 11 : 14} from={24} tone={i % 2 ? TONE.orchid : TONE.brand} band={TONE.lilac} className={i % 2 ? 'christmas-sway-a' : 'christmas-sway-b'} />
        })}
        <Gift x={78} y={110} w={144} h={76} tone={TONE.brand} ribbon={TONE.plum} lid={TONE.night} />
        <circle cx="150" cy="154" r="31" fill={TONE.white} />
        {total(170, TONE.brand)}
      </svg>
    )
  }

  return (
    <svg viewBox="10 0 280 190" className={className} aria-hidden="true">
      <path
        d={slots.map((k, i) => `M150 116Q${px(150 + k * 40)} ${px(92)} ${px(150 + k * 112)} ${px(48 + k * k * 26 - (i % 2) * 14)}`).join('')}
        stroke={TONE.lilac}
        strokeWidth="1.6"
        fill="none"
        pathLength={1}
        className="recap-draw"
      />
      {slots.map((k, i) => (
        <Firework key={i} cx={px(150 + k * 112)} cy={px(48 + k * k * 26 - (i % 2) * 14)} r={n > 6 ? 22 : n > 4 ? 28 : 38} rays={n > 6 ? 16 : 22} tone={i % 2 ? TONE.orchid : TONE.brand} soft={i % 2 ? TONE.brand : TONE.orchid} core={TONE.night} delay={0.15 + i * 0.12} />
      ))}
      <path d="M92 190V160A58 58 0 0 1 208 160V190Z" fill={TONE.night} />
      <path d={dots(Array.from({ length: 13 }, (_, i) => polar(150, 160, 66, 180 + i * 15)), 2.4)} fill={TONE.orchid} />
      {total(172, TONE.white)}
      <path d="M20 188H280" stroke={TONE.lilac} strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
