// ---------------------------------------------------------------------------
// /api/search/semantic
//
// Public search over treatments and blog articles, used by the phone search
// sheet and the /services page. No sign-in: everything here is already on
// public pages.
//
// Request:
//   { "query": "I get spots before my period", "kinds": ["service","blog"], "limit": 6 }
//
// Response:
//   { ok: true, results: SearchHit[] }   (see lib/service-search.ts)
//
// Upstash Vector ranks by meaning. When it is not configured, is down or has
// nothing, the catalog itself is searched by words, so a visitor always gets
// an answer for something the spa offers. Names, prices and links come from
// the live catalog either way.
// ---------------------------------------------------------------------------

import { NextResponse } from 'next/server'
import { z } from 'zod'
import { semanticSearch, type VectorEntryType, type VectorSearchHit } from '@/lib/vector'
import type { CatalogCategory } from '@/lib/services-catalog'
import { getMergedCatalog } from '@/lib/services-catalog-db'
import { getPublishedPosts } from '@/lib/blog'
import {
  categoryHit,
  searchCatalog,
  searchPosts,
  treatmentHit,
  type SearchHit,
  type SearchablePost,
} from '@/lib/service-search'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const Body = z.object({
  query: z.string().trim().min(2).max(300),
  kinds: z
    .array(z.enum(['service', 'service-category', 'blog', 'faq']))
    .optional(),
  limit: z.number().int().min(1).max(12).optional(),
})

// People search as they type, so hold the catalog for a minute instead of
// reading it on every pause. Same lifetime as /api/services-catalog.
const CATALOG_TTL_MS = 60_000
let held: { at: number; catalog: Promise<CatalogCategory[]> } | null = null

function loadCatalog(): Promise<CatalogCategory[]> {
  if (!held || Date.now() - held.at > CATALOG_TTL_MS) {
    const catalog = getMergedCatalog()
    held = { at: Date.now(), catalog }
    catalog.catch(() => {
      held = null
    })
  }
  return held.catalog
}

/** Gives an index entry today's name, price and link. Null when the spa no longer offers it. */
function currentHit(hit: VectorSearchHit, catalog: CatalogCategory[]): SearchHit | null {
  if (hit.type === 'service' || hit.type === 'service-category') {
    const [slug, treatmentId] = hit.sourceId.split('/')
    const category = catalog.find((c) => c.slug === slug)
    if (!category) return null
    if (hit.type === 'service-category') return categoryHit(category, hit.score)
    const treatment = category.treatments.find((t) => t.id === treatmentId)
    return treatment ? treatmentHit(category, treatment, hit.score) : null
  }
  return {
    kind: hit.type,
    title: hit.title,
    summary: hit.summary ?? null,
    url: hit.url,
    score: Math.round(hit.score * 100) / 100,
    tags: hit.tags ?? [],
    priceFrom: null,
    duration: null,
    image: null,
    category: null,
    helpsWith: [],
  }
}

export async function POST(req: Request) {
  let parsed: z.infer<typeof Body>
  try {
    const json = await req.json()
    parsed = Body.parse(json)
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof z.ZodError ? err.flatten() : 'Invalid JSON body.',
      },
      { status: 400 },
    )
  }

  const types: VectorEntryType[] | undefined =
    parsed.kinds && parsed.kinds.length > 0 ? parsed.kinds : undefined
  const limit = parsed.limit ?? 8

  const [catalog, vectorHits] = await Promise.all([
    loadCatalog(),
    semanticSearch({ query: parsed.query, topK: limit, types }).catch(() => [] as VectorSearchHit[]),
  ])

  const byMeaning = vectorHits
    .map((h) => currentHit(h, catalog))
    .filter((h): h is SearchHit => h !== null)
    .slice(0, limit)
  if (byMeaning.length > 0) return NextResponse.json({ ok: true, results: byMeaning })

  const wants = (kind: VectorEntryType) => !types || types.includes(kind)
  const posts = wants('blog')
    ? searchPosts(parsed.query, await getPublishedPosts({ limit: 30 }).catch(() => [] as SearchablePost[]))
    : []
  const treatments = wants('service')
    ? searchCatalog(parsed.query, catalog, Math.max(1, limit - posts.length))
    : []

  return NextResponse.json({ ok: true, results: [...treatments, ...posts].slice(0, limit) })
}
