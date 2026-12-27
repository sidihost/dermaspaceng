'use client'

import useSWR from 'swr'
import type { CatalogCategory } from '@/lib/services-catalog'
import { TREATMENTS, type PreviewTreatment } from './preview-data'

type Treatments = Record<keyof typeof TREATMENTS, PreviewTreatment>

/** Applies the prices and durations an admin has set to the preview's
 *  treatments. Anything missing keeps its catalog value. */
export function applyCatalog(catalog: CatalogCategory[] | undefined): Treatments {
  if (!Array.isArray(catalog)) return TREATMENTS
  const out = { ...TREATMENTS } as Treatments
  for (const key of Object.keys(out) as (keyof typeof TREATMENTS)[]) {
    const pick = out[key]
    const live = catalog.find((c) => c.slug === pick.categorySlug)?.treatments.find((t) => t.id === pick.id)
    if (!live) continue
    out[key] = {
      ...pick,
      name: live.name,
      naira: live.priceFrom,
      minutes: parseInt(live.duration, 10) || pick.minutes,
    }
  }
  return out
}

/** Same endpoint the booking page uses, so the preview never shows an old
 *  price. The cache key differs on purpose: /booking stores the bare list
 *  under the plain URL, and sharing the key would hand it this shape. */
export function useLiveTreatments(): { treatments: Treatments; catalog: CatalogCategory[] | undefined } {
  const { data } = useSWR<{ catalog?: CatalogCategory[] }>(
    ['homepage-preview', '/api/services-catalog'],
    ([, url]: [string, string]) => fetch(url).then((r) => r.json()),
    { revalidateOnFocus: false, revalidateOnReconnect: false },
  )
  const catalog = Array.isArray(data?.catalog) ? data.catalog : undefined
  return { treatments: applyCatalog(catalog), catalog }
}
