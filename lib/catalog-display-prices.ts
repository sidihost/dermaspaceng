import { formatNaira, type CatalogCategory, type CatalogTreatment } from './services-catalog'

export function findTreatment(catalog: CatalogCategory[], category: string, id: string) {
  return catalog.find((c) => c.slug === category)?.treatments.find((t) => t.id === id)
}

export function packageDisplayPrice(treatment: CatalogTreatment) {
  const was = treatment.description.match(/Was ₦([\d,]+)/i)
  const originalPrice = was ? Number(was[1].replaceAll(',', '')) : undefined
  return { price: treatment.priceFrom, originalPrice: originalPrice && originalPrice > treatment.priceFrom ? originalPrice : undefined, duration: treatment.duration }
}

/** Gender/full-face supplements are already recorded on the shared price list.
 * Missing supplements are quoted, not invented. The female starting price is
 * always priceFrom, so an admin price edit wins over old narrative amounts. */
export function laserDisplayPrice(treatment: CatalogTreatment) {
  const male = treatment.description.match(/Male from ₦([\d,]+)(?:\s*\/\s*₦([\d,]+))?/i)
  const fullFace = treatment.id === 'laser-half-face'
    ? treatment.description.match(/Full-face ₦([\d,]+)/i)?.[1] : undefined
  const money = (value: string) => formatNaira(Number(value.replaceAll(',', '')))
  return {
    female: formatNaira(treatment.priceFrom) + (fullFace ? ` / ${money(fullFace)}` : ''),
    male: male ? money(male[1]) + (male[2] ? ` / ${money(male[2])}` : '') : 'Ask our team',
    duration: treatment.duration,
  }
}
