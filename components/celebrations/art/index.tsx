import type { CelebrationOccasion } from '@/lib/celebrations'
import { CrystalLattice, FestiveBackdrop, SnowyForestHills } from '@/components/shared/festive-patterns'
import { BirthdayBackdrop, BirthdayScene } from './birthday-scene'
import { ChristmasScene } from './christmas-scene'
import { NewYearBackdrop, NewYearScene } from './new-year-scene'
import { Balloon, Bauble, Firework, Leaf, Peony, TONE } from './shared'

export { DaysArt, VisitsArt } from './number-art'

export function OccasionScene({ occasion, className }: { occasion: CelebrationOccasion; className?: string }) {
  if (occasion === 'christmas') return <ChristmasScene className={className} />
  if (occasion === 'new-year') return <NewYearScene className={className} />
  return <BirthdayScene className={className} />
}

/**
 * Full-screen artwork behind the cards. `quiet` leaves out what hangs from the
 * top, for screens whose heading sits there.
 */
export function RecapBackdrop({ occasion, quiet = false }: { occasion: CelebrationOccasion; quiet?: boolean }) {
  if (occasion === 'christmas') {
    if (!quiet) return <FestiveBackdrop occasion={occasion} />
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <CrystalLattice lineOpacity={0.08} crystalOpacity={0.24} />
        <div className="absolute inset-x-0 bottom-[40px] h-[92px] overflow-hidden [@media(max-height:739px)]:hidden">
          <SnowyForestHills height={92} treeHeight={26} />
        </div>
        <div className="absolute inset-x-0 bottom-0 h-[40px] bg-[#3E104B]" />
      </div>
    )
  }
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      {occasion === 'new-year' ? <NewYearBackdrop quiet={quiet} /> : <BirthdayBackdrop bunting={!quiet} />}
    </div>
  )
}

/** Festive dressing around the arched treatment photo (300 x 300 box). */
export function PhotoDressing({ occasion, className }: { occasion: CelebrationOccasion; className?: string }) {
  return (
    <svg viewBox="0 0 300 300" preserveAspectRatio="xMidYMid meet" className={className} aria-hidden="true">
      {occasion === 'new-year' && (
        <>
          <Firework cx={38} cy={52} r={36} rays={24} />
          <Firework cx={266} cy={86} r={28} rays={20} tone={TONE.lilac} soft={TONE.orchid} delay={0.3} />
          <Firework cx={26} cy={232} r={20} rays={16} tone={TONE.lilac} soft={TONE.orchid} delay={0.5} />
        </>
      )}
      {occasion === 'birthday' && (
        <>
          <Balloon cx={34} cy={62} r={24} tone={TONE.ivory} string={120} lean={6} stringTone={TONE.lilac} />
          <Balloon cx={268} cy={82} r={21} tone={TONE.orchid} string={110} lean={-6} stringTone={TONE.lilac} delay={0.7} />
          <Leaf x={40} y={262} length={44} angle={-60} tone={TONE.orchid} />
          <Leaf x={66} y={278} length={42} angle={-14} tone={TONE.brand} />
          <Peony cx={38} cy={264} r={32} tones={[TONE.lilac, TONE.ivory, TONE.lilac]} />
          <Peony cx={78} cy={284} r={20} tones={[TONE.brand, TONE.orchid, TONE.mist]} line={TONE.ivory} />
        </>
      )}
      {occasion === 'christmas' && (
        <>
          <Bauble cx={34} cy={92} r={20} from={0} tone={TONE.ivory} band={TONE.orchid} className="christmas-sway-a" />
          <Bauble cx={266} cy={70} r={18} from={0} tone={TONE.orchid} band={TONE.ivory} className="christmas-sway-b" />
          {[-150, -118, -84, -52, -20, 10].map((a, i) => (
            <Leaf key={a} x={44} y={270} length={48} angle={a} tone={i % 2 ? TONE.orchid : TONE.brand} />
          ))}
          <circle cx="44" cy="268" r="9" fill={TONE.white} />
          <circle cx="60" cy="278" r="8" fill={TONE.lilac} />
          <circle cx="32" cy="282" r="7" fill={TONE.white} />
        </>
      )}
    </svg>
  )
}
