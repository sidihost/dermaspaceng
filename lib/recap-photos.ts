/**
 * Real Dermaspace photography for the recap stories: the customer's favourite
 * treatment and the branch they visit most. Server only (reads the catalogue).
 */
import type { RecapPayload } from '@/lib/birthday'
import type { CatalogCategory } from '@/lib/services-catalog'
import { getMergedCatalog } from '@/lib/services-catalog-db'

export interface RecapPhotos {
  treatment: string
  location: string
}

const TREATMENT_FALLBACK = '/images/newsletter-spa-sanctuary-clean.jpg'
const LOCATION_FALLBACK = '/images/hero-4.jpg'

export function findTreatmentPhoto(
  name: string | null,
  catalog: CatalogCategory[],
): string {
  // Bookings store a chosen option as "Treatment — option" (lib/booking.ts).
  const wanted = name?.split(' — ')[0].trim().toLowerCase()
  if (!wanted) return TREATMENT_FALLBACK
  const match = catalog.find((category) =>
    category.treatments.some((t) => t.name.trim().toLowerCase() === wanted),
  )
  return match?.image || TREATMENT_FALLBACK
}

export function findLocationPhoto(name: string | null): string {
  const branch = name?.trim().toLowerCase() ?? ''
  if (branch.includes('ikoyi')) return '/images/spaces-hd/ikoyi-lounge-area.jpg'
  if (branch === 'vi' || branch.includes('victoria')) return '/images/spaces-hd/vi-reception-area.jpg'
  return LOCATION_FALLBACK
}

export async function getRecapPhotos(recap: RecapPayload): Promise<RecapPhotos> {
  let catalog: CatalogCategory[] = []
  try {
    catalog = await getMergedCatalog()
  } catch {
    catalog = []
  }
  return {
    treatment: findTreatmentPhoto(recap.stats.topTreatment, catalog),
    location: findLocationPhoto(recap.stats.topLocation),
  }
}
