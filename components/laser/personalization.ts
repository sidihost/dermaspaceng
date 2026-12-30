import type { Booking, BookingService } from '@/hooks/use-user-personalization'
import { SERVICES_CATALOG, type CatalogCategory } from '@/lib/services-catalog'
import { getLaserPrices, packageDeals, peelPrices, zoneGroups } from './laser-prices'
import { BACK_PICTURE, PEEL_PICTURE } from './laser-pictures'

const normal = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '')
const pricedHair = new Set([...zoneGroups.flatMap((g) => g.zones.map((z) => normal(z.name))), ...packageDeals.map((d) => normal(d.name))])
const pricedPeel = new Set(peelPrices.map((p) => normal(p.name)))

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
export function laserSuggestion(concerns: string[], catalog: CatalogCategory[] = SERVICES_CATALOG) {
  const { fromPrice } = getLaserPrices(catalog)
  if (concerns.some((c) => /hair|ingrown/i.test(c))) return {
    title: 'Laser hair removal', from: fromPrice.hair, picture: BACK_PICTURE.src, href: '#pricing',
    text: 'For your hair concerns. Ask your therapist if it suits you before booking.',
  }
  if (concerns.some((c) => /acne|pigment|oil|pores/i.test(c))) return {
    title: 'Hollywood carbon peel', from: fromPrice.peel, picture: PEEL_PICTURE.src, href: '#carbon-peel',
    text: 'For your skin concerns. Ask your therapist if it suits you before booking.',
  }
  return {
    title: 'Find your next treatment', from: fromPrice.hair, picture: BACK_PICTURE.src, href: '#pricing',
    text: 'Hair removal and carbon peels are priced below. Your therapist can help you choose.',
  }
}
