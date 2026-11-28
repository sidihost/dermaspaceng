import { NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import {
  SERVICES_CATALOG,
  getCategoryBySlug,
  type CatalogCategory,
  type CatalogTreatment,
} from '@/lib/services-catalog'

export const dynamic = 'force-dynamic'

interface VisitedItem {
  kind: 'category'
  slug: string
  title: string
  description: string
  image: string
  href: string
  count: number
}

interface BookedItem {
  kind: 'treatment' | 'category'
  slug: string
  treatmentId: string | null
  title: string
  subtitle: string
  image: string
  href: string
  count: number
}

function findTreatmentByName(
  category: CatalogCategory,
  treatmentName: string,
): CatalogTreatment | null {
  const needle = treatmentName.trim().toLowerCase()
  return (
    category.treatments.find((t) => t.name.toLowerCase() === needle) ?? null
  )
}

export async function GET() {
  const mostVisited: VisitedItem[] = []
  const mostBooked: BookedItem[] = []

  // 1. Most-visited service pages — group by path, last 30 days.
  try {
    const rows = (await sql`
      SELECT path, COUNT(*)::int AS visits
      FROM page_views
      WHERE path LIKE '/services/%'
        AND created_at >= NOW() - INTERVAL '30 days'
      GROUP BY path
      ORDER BY visits DESC
      LIMIT 12
    `) as Array<{ path: string; visits: number }>

    for (const row of rows) {
      const slug = row.path.replace(/^\/services\//, '').split('/')[0]
      if (!slug) continue
      const category = getCategoryBySlug(slug)
      if (!category) continue
      mostVisited.push({
        kind: 'category',
        slug: category.slug,
        title: category.title,
        description: category.tagline,
        image: category.image,
        href: `/services/${category.slug}`,
        count: row.visits,
      })
    }
  } catch (err) {
    console.warn('recommendations: page_views aggregation skipped:', err)
  }

  // 2. Most-booked treatments — group by category + treatment, last 60 days.
  try {
    const rows = (await sql`
      SELECT bs.category_name, bs.treatment_name, COUNT(*)::int AS bookings
      FROM booking_services bs
      JOIN bookings b ON b.id = bs.booking_id
      WHERE b.status IN ('confirmed', 'completed', 'pending')
        AND b.created_at >= NOW() - INTERVAL '60 days'
      GROUP BY bs.category_name, bs.treatment_name
      ORDER BY bookings DESC
      LIMIT 12
    `) as Array<{
      category_name: string
      treatment_name: string
      bookings: number
    }>

    for (const row of rows) {
      const category = SERVICES_CATALOG.find(
        (c) => c.title.toLowerCase() === row.category_name.toLowerCase(),
      )
      if (!category) continue

      const treatment = findTreatmentByName(category, row.treatment_name)

      if (treatment) {
        mostBooked.push({
          kind: 'treatment',
          slug: category.slug,
          treatmentId: treatment.id,
          title: treatment.name,
          subtitle: `${category.title} · ${treatment.duration}`,
          image: category.image,
          href: `/services/${category.slug}#${treatment.id}`,
          count: row.bookings,
        })
      } else {
        mostBooked.push({
          kind: 'category',
          slug: category.slug,
          treatmentId: null,
          title: row.treatment_name,
          subtitle: category.title,
          image: category.image,
          href: `/services/${category.slug}`,
          count: row.bookings,
        })
      }
    }
  } catch (err) {
    console.warn('recommendations: bookings aggregation skipped:', err)
  }

  return NextResponse.json(
    {
      mostVisited,
      mostBooked,
      generatedAt: new Date().toISOString(),
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=120, stale-while-revalidate=300',
      },
    },
  )
}
