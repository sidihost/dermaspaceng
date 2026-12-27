import type { Booking, BookingService } from '@/hooks/use-user-personalization'
import { packageDeals, zoneGroups } from './laser-prices'

const normal = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')
const pricedHair = new Set([...zoneGroups.flatMap((g) => g.zones.map((z) => normal(z.name))), ...packageDeals.map((d) => normal(d.name))])
const pricedPeel = new Set(['Full Face', 'Half Face', 'Full Neck', 'Half Neck', 'Full Back', 'Half Back', 'Under Arm', 'Elbow', 'Knee'].map(normal))

/** Category matters: a facial with the same area name is not a laser rebook. */
export function isPricedLaser(service: BookingService) {
  const peel = /carbon|peel/i.test(service.categoryName + ' ' + service.treatmentName)
  const name = normal(service.treatmentName.replace(/hollywood carbon peel|carbon peel|laser hair removal/ig, ''))
  return peel ? pricedPeel.has(name) : /laser|hair removal/i.test(service.categoryName) && pricedHair.has(name)
}

export function lastLaserVisit(bookings: Booking[], now = Date.now()) {
  return bookings.filter((b) => b.status === 'completed' && Number.isFinite(Date.parse(b.appointmentDate)) &&
    Date.parse(b.appointmentDate) <= now && b.services.some(isPricedLaser))
    .sort((a, b) => Date.parse(b.appointmentDate) - Date.parse(a.appointmentDate))[0]
}

/** Suggestions stay within this page's prices and invite consultation, not diagnosis. */
export function laserSuggestion(concerns: string[]) {
  if (concerns.some((c) => /hair|ingrown/i.test(c))) return {
    title: 'Explore laser hair removal', href: '#pricing',
    text: 'For your hair concerns, explore the priced areas below and discuss suitability with your therapist.',
  }
  if (concerns.some((c) => /acne|pigment|oil|pores/i.test(c))) return {
    title: 'Explore Hollywood carbon peel', href: '#carbon-peel',
    text: 'For your skin concerns, ask your therapist whether a carbon peel is suitable before booking.',
  }
  return {
    title: 'Find your next treatment', href: '#pricing',
    text: 'Compare the laser hair removal and carbon peel prices here. Your therapist can help you choose.',
  }
}
