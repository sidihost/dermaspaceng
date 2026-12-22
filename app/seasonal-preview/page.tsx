import CelebrationLocked from '@/components/celebrations/celebration-locked'
import CelebrationWrapped from '@/components/celebrations/celebration-wrapped'
import type { RecapPayload } from '@/lib/birthday'

export const dynamic = 'force-dynamic'

const recap: RecapPayload = {
  user: { firstName: 'Amara', lastName: 'Okafor' },
  isBirthdayToday: false,
  birthday: null,
  joinedOn: '2025-03-02',
  daysWithUs: 660,
  stats: {
    totalBookings: 14,
    totalSpentNaira: 642000,
    topTreatment: 'HydraFacial Signature',
    topTreatmentCount: 6,
    topLocation: 'Victoria Island',
    topLocationCount: 9,
    busiestMonth: 'November',
  },
} as RecapPayload

export default async function Page({ searchParams }: { searchParams: Promise<{ v?: string; occ?: string }> }) {
  const sp = await searchParams
  const occ = sp.occ === 'new-year' ? 'new-year' : 'christmas'
  if (sp.v === 'locked') {
    return <CelebrationLocked occasion={occ} reason={'season_closed'} firstName="Amara" />
  }
  return <CelebrationWrapped recap={recap} occasion={occ} />
}
