import type { CatalogCategory } from '@/lib/services-catalog'
import type { WizardServiceChoice } from '@/components/booking/wizard/types'

export interface ExampleTreatment extends WizardServiceChoice {
  image: string
}

/** A small window into the same branch-filtered catalogue as /booking.
 * No second list of business names, prices or branch rules to maintain. */
export function exampleTreatments(catalog: CatalogCategory[], locationId: string): ExampleTreatment[] {
  return catalog.flatMap((category) => {
    const offered = category.treatments.filter((treatment) =>
      !treatment.availableLocations?.length || treatment.availableLocations.includes(locationId),
    )
    const treatment = offered.find((item) => item.popular) ?? offered[0]
    if (!treatment) return []
    const variant = treatment.variants?.[0]
    return [{
      categoryId: category.slug,
      categoryName: category.title,
      treatmentId: treatment.id,
      treatmentName: treatment.name,
      ...(variant ? { variantId: variant.id, variantLabel: variant.label } : {}),
      duration: parseInt(variant?.duration ?? treatment.duration, 10) || 60,
      priceKobo: Math.round((variant?.price ?? treatment.priceFrom) * 100),
      image: category.image,
    }]
  }).slice(0, 3)
}

/** Illustrative times only: never query or claim live slot availability. */
export function exampleTimes(opensAt: string, closesAt: string, duration: number): string[] {
  const minutes = (value: string) => {
    const [hours, mins] = value.split(':').map(Number)
    return hours * 60 + mins
  }
  const open = minutes(opensAt)
  const close = minutes(closesAt)
  if (!Number.isFinite(open) || !Number.isFinite(close) || duration <= 0) return []
  const first = Math.max(Math.ceil(open / 30) * 30, 14 * 60)
  const start = first + duration <= close ? first : Math.ceil(open / 30) * 30
  const slots: string[] = []
  for (let time = start; time + duration <= close && slots.length < 3; time += 30) {
    slots.push(`${String(Math.floor(time / 60)).padStart(2, '0')}:${String(time % 60).padStart(2, '0')}`)
  }
  return slots
}
