import type { CatalogCategory } from '@/lib/services-catalog'

/** Search the branch-filtered list only. Selections live in the wizard, so
 * clearing or changing a search never changes the price or the basket. */
export function matchingTreatments(catalog: CatalogCategory[], search: string): CatalogCategory[] {
  const query = search.trim().toLowerCase()
  if (!query) return catalog
  return catalog
    .map((category) =>
      category.title.toLowerCase().includes(query)
        ? category
        : {
            ...category,
            treatments: category.treatments.filter((t) => t.name.toLowerCase().includes(query)),
          },
    )
    .filter((category) => category.treatments.length > 0)
}
