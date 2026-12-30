// ---------------------------------------------------------------------------
// lib/services-catalog-db.ts
//
// Merges the code-shipped `SERVICES_CATALOG` (lib/services-catalog.ts)
// with admin-managed extensions persisted in
// `service_categories_ext` and `service_treatments_ext`
// (scripts/470-service-catalog-extensions.sql).
//
// This is a SERVER module — it imports `sql` and so cannot be bundled
// to the client. Client surfaces (booking wizard, services-step) must
// fetch through `/api/services-catalog` instead.
//
// Merge rules
// -----------
//   • Categories: code rows are the baseline. A DB row with the same
//     slug REPLACES the code row (allowing admins to retitle / repath
//     existing categories). DB rows with new slugs are appended.
//     `is_active = FALSE` on a DB row removes the category entirely.
//
//   • Treatments: same rules, scoped per category. A DB row with
//     (category_slug, override_for_slug) matching a code treatment
//     replaces it; otherwise it's appended. `is_active = FALSE`
//     removes the treatment from the merged result.
//
//   • Display order: DB `display_order` wins when present, falling
//     back to the original code position.
//
// We always fail soft. If the extension tables don't exist yet (older
// environments), we return the code catalog unchanged so booking,
// /services and the chatbot keep working without a migration step.
// ---------------------------------------------------------------------------

import { mergeCatalog, type DbCategoryRow, type DbTreatmentRow } from './services-catalog-merge'
import { sql } from '@/lib/db'
import type { CatalogCategory } from '@/lib/services-catalog'

/**
 * Build the merged catalog. Pure read — never mutates anything.
 */
export async function getMergedCatalog(): Promise<CatalogCategory[]> {
  let dbCategories: DbCategoryRow[] = []
  let dbTreatments: DbTreatmentRow[] = []

  try {
    const cats = (await sql`
      SELECT id, slug, title, tagline, description, image_url,
             display_order, is_active, override_for_slug
      FROM service_categories_ext
      ORDER BY display_order ASC, title ASC
    `) as unknown as DbCategoryRow[]
    dbCategories = cats
  } catch {
    // Migration 470 not applied — silently fall through.
  }

  try {
    const treats = (await sql`
      SELECT id, category_slug, slug, name, duration_minutes, price_naira,
             description, popular, concerns, is_active, display_order,
             override_for_slug, available_locations
      FROM service_treatments_ext
      ORDER BY display_order ASC, name ASC
    `) as unknown as DbTreatmentRow[]
    dbTreatments = treats
  } catch {
    // Migration 470 not applied — silently fall through.
  }

  return mergeCatalog(dbCategories, dbTreatments)
}
