import { SERVICES_CATALOG, type CatalogCategory } from '@/lib/services-catalog'
import { findTreatment, laserDisplayPrice } from '@/lib/catalog-display-prices'

/**
 * What laser treatments cost and how long they take, for one session with VAT
 * included. The body figure, the package cards, the peel tiles and the full
 * price list all read from here.
 */
export type Audience = 'women' | 'men'

const zoneCopy = [
  {
    title: 'Face and neck',
    tab: 'Face' as const,
    zones: [
      { name: 'Chin / Cheeks', catalogId: 'laser-chin-cheeks' },
      { name: 'Neck', catalogId: 'laser-neck' },
      { name: 'Upper Lip', catalogId: 'laser-upper-lip' },
      { name: 'Nostrils', catalogId: 'laser-nostrils' },
      { name: 'Uni Brow', catalogId: 'laser-uni-brow' },
      { name: 'Half Face', catalogId: 'laser-half-face' },
      { name: 'Full Face', catalogId: 'laser-half-face', facePart: 1 },
    ],
  },
  {
    title: 'Arms and upper body',
    tab: 'Body' as const,
    zones: [
      { name: 'Under Arm', catalogId: 'laser-underarm' },
      { name: 'Half Arm', catalogId: 'laser-half-arm' },
      { name: 'Full Arm', catalogId: 'laser-full-arm' },
      { name: 'Chest', catalogId: 'laser-chest' },
      { name: 'Nipples', catalogId: 'laser-nipples' },
      { name: 'Half Belly', catalogId: 'laser-half-belly' },
      { name: 'Full Belly', catalogId: 'laser-belly' },
      { name: 'Half Back', catalogId: 'laser-half-back' },
      { name: 'Full Back', catalogId: 'laser-full-back' },
    ],
  },
  {
    title: 'Bikini area',
    tab: 'Bikini' as const,
    zones: [
      { name: 'Bikini Line', catalogId: 'laser-bikini-line' },
      { name: 'Brazilian', catalogId: 'laser-brazilian' },
      {
        name: 'Hollywood + Bell Line + Butt Hole', catalogId: 'laser-hollywood-combo', promo: true,
      },
      { name: 'Butt Cheeks', catalogId: 'laser-butt-cheeks' },
      { name: 'Insep', catalogId: 'laser-insep' },
    ],
  },
  {
    title: 'Legs',
    tab: 'Legs' as const,
    zones: [
      { name: 'Half Leg', catalogId: 'laser-half-leg' },
      { name: 'Full Leg', catalogId: 'laser-full-leg' },
    ],
  },
]

const packageCopy = [
  { name: 'Full Body', catalogId: 'laser-full-body' },
  { name: 'Half Body', catalogId: 'laser-half-body' },
  { name: 'Chin + Neck', catalogId: 'laser-chin-neck', promo: true },
  { name: 'Full Leg + Bikini Line', catalogId: 'laser-full-leg-bikini', promo: true },
  { name: 'Full Arm + Under Arm', catalogId: 'laser-full-arm-underarm', promo: true },
  { name: 'Bikini Line + Belly Line', catalogId: 'laser-bikini-belly', promo: true },
  { name: 'Underarm + Hollywood', catalogId: 'laser-underarm-hollywood', promo: true },
]

const peelCopy = [
  { name: 'Full Face', catalogId: 'full-face-carbon-peel' },
  { name: 'Half Face', catalogId: 'half-face-carbon-peel' },
  { name: 'Full Neck', catalogId: 'full-neck-carbon-peel' },
  { name: 'Half Neck', catalogId: 'half-neck-carbon-peel' },
  { name: 'Full Back', catalogId: 'full-back-acne-laser' },
  { name: 'Half Back', catalogId: 'half-back-acne-laser' },
  { name: 'Under Arm', catalogId: 'underarm-carbon-peel' },
  { name: 'Elbow', catalogId: 'elbow-carbon-peel' },
  { name: 'Knee', catalogId: 'knee-carbon-peel' },
]


/** The existing body-map labels are presentation only; every amount and time
 * comes from the same merged catalog as booking and the services pages. */
export function getLaserPrices(catalog: CatalogCategory[] = SERVICES_CATALOG) {
  const priced = <T extends { catalogId: string; facePart?: number }>(copy: T[], category: string) =>
    copy.flatMap((item) => {
      const treatment = findTreatment(catalog, category, item.catalogId)
      if (!treatment) return []
      const display = laserDisplayPrice(treatment)
      const part = item.facePart ?? 0
      const amount = (value: string) => value.split(' / ')[part]?.replace('₦', '') ?? 'Ask our team'
      return [{ ...item, women: amount(display.female), men: amount(display.male), time: display.duration }]
    })
  const zoneGroups = zoneCopy.map((g) => ({ ...g, zones: priced(g.zones, 'laser-hair-removal') }))
    .filter((g) => g.zones.length > 0)
  const packageDeals = priced(packageCopy, 'laser-package-deals')
  const peelPrices = peelCopy.flatMap((item) => {
    const t = findTreatment(catalog, 'hollywood-peel', item.catalogId)
    return t ? [{ ...item, price: t.priceFrom.toLocaleString('en-NG') }] : []
  })
  const lowest = (prices: string[]) => {
    const values = prices.map((p) => Number(p.replaceAll(',', ''))).filter(Number.isFinite)
    return values.length ? Math.min(...values).toLocaleString('en-NG') : 'Ask our team'
  }
  return {
    zoneGroups, packageDeals, peelPrices,
    fromPrice: {
      hair: lowest(zoneGroups.flatMap((g) => g.zones.flatMap((z) => [z.women, z.men]))),
      peel: lowest(peelPrices.map((p) => p.price)),
      packages: lowest(packageDeals.flatMap((d) => [d.women, d.men])),
    },
  }
}

// Pure code fallback for existing imports/tests; client views call getLaserPrices
// with their live catalog. This is derived data, never a second price list.
export const { zoneGroups, packageDeals, peelPrices, fromPrice } = getLaserPrices()
