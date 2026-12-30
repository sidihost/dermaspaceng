// Plain word search over the treatment catalog, plus the shape both search
// screens share. No database or network access, so it also runs in tests and
// in the browser. /api/search/semantic uses it whenever the vector index is
// missing or has no answer.

import type { CatalogCategory, CatalogTreatment } from '@/lib/services-catalog'

export type SearchKind = 'service' | 'service-category' | 'blog' | 'faq'

export interface SearchHit {
  kind: SearchKind
  title: string
  summary: string | null
  url: string
  score: number
  tags: string[]
  priceFrom: string | null
  duration: string | null
  image: string | null
  /** The part of the menu a treatment sits in. Null for articles. */
  category: { slug: string; title: string; url: string } | null
  /** Plain words for what a treatment is good for. */
  helpsWith: string[]
}

export interface SearchGroup {
  key: string
  title: string
  url: string | null
  image: string | null
  tagline: string | null
  hits: SearchHit[]
}

// Catalog sections that have their own page. The rest are only listed in the
// booking menu, where every section appears.
const SECTION_PAGES: Record<string, string> = {
  'facial-treatments': '/services/facial-treatments',
  'body-treatments': '/services/body-treatments',
  'nail-care': '/services/nail-care',
  waxing: '/services/waxing',
  'laser-hair-removal': '/services/laser-hair-removal',
  'laser-package-deals': '/services/laser-package-deals',
  'hollywood-peel': '/laser-tech#carbon-peel',
  'experience-packages': '/packages',
}

export function sectionUrl(slug: string): string {
  return SECTION_PAGES[slug] ?? '/booking'
}

// What people say, and the catalog's words for it. Longer phrases win, so
// "hair loss" never reads as "hair".
const CONCEPTS: [said: string[], means: string[]][] = [
  [['dark marks', 'dark mark', 'dark spots', 'dark spot', 'hyperpigmentation', 'melasma', 'sun spots', 'uneven skin'], ['melasma', 'pigmentation', 'deep pigmentation', 'post-acne marks', 'uneven tone', 'sun damage']],
  [['hair loss', 'losing hair', 'losing my hair', 'thin edges', 'thinning hair', 'my edges'], ['hair loss', 'thinning edges', 'hairline regrowth']],
  [['unwanted hair', 'hair removal', 'remove hair', 'shaving', 'shave'], ['hair removal', 'intimate hair removal', 'facial grooming']],
  [['razor bumps', 'ingrown hair', 'ingrown hairs', 'bumps'], ['razor bumps', 'ingrown hairs']],
  [['acne scars', 'acne scar', 'scars', 'scar'], ['acne scars', 'post-acne marks', 'skin texture']],
  [['stretch marks', 'stretch mark'], ['stretch marks']],
  [['back pain', 'backache', 'aching back', 'sore back', 'back ache', 'back hurts'], ['back pain', 'muscle pain', 'knots', 'neck pain', 'shoulder pain']],
  [['acne', 'pimples', 'pimple', 'spots', 'spot', 'breakouts', 'breakout', 'breaking out', 'zits'], ['acne', 'breakouts', 'back acne', 'body acne']],
  [['sore', 'aches', 'ache', 'aching', 'pain', 'painful', 'knots', 'stiff', 'tight muscles'], ['muscle pain', 'knots', 'stiffness', 'back pain', 'muscle tension']],
  [['stress', 'stressed', 'relax', 'relaxing', 'relaxation', 'unwind', 'anxious', 'tension'], ['stress', 'relaxation', 'deep relaxation', 'muscle tension']],
  [['tired', 'exhausted', 'fatigue'], ['fatigue', 'stress', 'tired feet']],
  [['dry', 'itchy', 'flaky', 'dehydrated', 'hydration', 'hydrate'], ['dehydration', 'sensitive skin', 'dullness']],
  [['wrinkles', 'wrinkle', 'fine lines', 'ageing', 'aging', 'anti aging', 'anti ageing'], ['fine lines', 'anti-ageing']],
  [['glow', 'glowing', 'bridal', 'bride', 'wedding', 'event', 'dull', 'brighten', 'brightening'], ['glow', 'brightening', 'dullness', 'dull skin', 'events']],
  [['pregnant', 'pregnancy', 'expecting'], ['pregnancy', 'prenatal care']],
  [['new mum', 'new mom', 'postpartum', 'post partum', 'after birth'], ['post partum', 'postnatal recovery']],
  [['couples', 'couple', 'partner', 'anniversary'], ['couple']],
  [['men', 'man', 'male', 'guys', 'husband', 'boyfriend'], ["men's grooming", "gentleman's"]],
  [['nails', 'nail'], ['nail', 'manicure', 'pedicure']],
  [['hands', 'hand'], ['manicure', 'hand']],
  [['feet', 'foot', 'heels'], ['pedicure', 'foot', 'tired feet']],
  [['face'], ['facial', 'face']],
]

const FILLER = new Set(
  ('a an the and or of to in on at for with from by is are am be my me i im ive it its this that you your we our do does did can could ' +
    'would should will have has had get gets getting got some something someone any anything need needs want wants looking look find help helps ' +
    'please best good better before after during when while week weeks day days month months period one what whats which who how why much price ' +
    'cost about really very so lot always keep feel feeling feels like near lagos treatment treatments service services skin body').split(' '),
)

function plain(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function hasPhrase(text: string, phrase: string): boolean {
  return ` ${text} `.includes(` ${phrase} `)
}

/** One idea in the query: the terms that count as a match for it. */
interface Idea {
  terms: string[]
  /** Typed as is, so slightly misspelt words may match. */
  loose: boolean
  /** The word still being typed, so its first letters are enough. */
  unfinished?: boolean
}

const PHRASES = CONCEPTS.flatMap(([said, means]) => said.map((s) => ({ said: plain(s), means: means.map(plain) }))).sort(
  (a, b) => b.said.length - a.said.length,
)

function readQuery(query: string): Idea[] {
  let rest = ` ${plain(query)} `
  const ideas: Idea[] = []
  const seen = new Set<string>()
  for (const { said, means } of PHRASES) {
    if (!rest.includes(` ${said} `)) continue
    rest = rest.replaceAll(` ${said} `, ' ')
    const key = means.join()
    if (!seen.has(key)) ideas.push({ terms: [said, ...means], loose: false })
    seen.add(key)
  }
  const words = rest.split(' ').filter(Boolean)
  const telling = words.filter((w) => w.length > 1 && !FILLER.has(w))
  // "skin" on its own still means something, so fall back to filler words.
  const typed = telling.length > 0 || ideas.length > 0 ? telling : words.filter((w) => w === 'skin' || w === 'body')
  const last = plain(query).split(' ').at(-1)
  for (const w of typed) ideas.push({ terms: [w], loose: true, unfinished: w === last })
  return ideas
}

/** True when the words differ by one letter added, dropped, changed or swapped. */
function oneTypoApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && a[i] === b[i]) i++
  const x = a.slice(i)
  const y = b.slice(i)
  return (
    x.slice(1) === y.slice(1) ||
    x === y.slice(1) ||
    x.slice(1) === y ||
    (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2))
  )
}

function matches(text: string, idea: Idea): number {
  if (idea.terms.some((t) => hasPhrase(text, t))) return 1
  if (!idea.loose) return 0
  const typed = idea.terms[0]
  let best = 0
  for (const word of text.split(' ')) {
    const begins = typed.length >= 3 && word.startsWith(typed)
    if (begins && (idea.unfinished || (typed.length >= 4 && word.length - typed.length <= 2))) best = Math.max(best, 0.9)
    else if (word.length >= 4 && typed.startsWith(word) && typed.length - word.length <= 2) best = Math.max(best, 0.8)
    else if (typed.length >= 5 && word.length >= 5 && oneTypoApart(typed, word)) best = Math.max(best, 0.7)
  }
  return best
}

function scoreFields(ideas: Idea[], fields: [text: string, weight: number][]): number {
  if (ideas.length === 0) return 0
  let total = 0
  let found = 0
  for (const idea of ideas) {
    const best = Math.max(...fields.map(([text, weight]) => matches(text, idea) * weight))
    total += best
    if (best > 0) found += 1
  }
  return total * (found / ideas.length)
}

/** Drops anything far weaker than the best match. */
function strongest<T extends { score: number }>(rows: T[], limit: number): T[] {
  const top = Math.max(0, ...rows.map((r) => r.score))
  return rows
    .filter((r) => r.score > 0 && r.score >= top * 0.45)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
}

const naira = (amount: number) => `₦${amount.toLocaleString('en-NG', { maximumFractionDigits: 0 })}`

// Sales labels rather than something a treatment is good for.
const NOT_A_CONCERN = new Set(['promo', 'package', 'course of treatment', 'savings', 'couple', 'luxury treatment'])

export function treatmentHit(category: CatalogCategory, treatment: CatalogTreatment, score: number): SearchHit {
  const url = sectionUrl(category.slug)
  return {
    kind: 'service',
    title: treatment.name,
    summary: treatment.description || null,
    url,
    score: Math.round(score * 100) / 100,
    tags: treatment.concerns ?? [],
    priceFrom: treatment.priceFrom > 0 ? naira(treatment.priceFrom) : null,
    duration: treatment.duration || null,
    image: category.image || null,
    category: { slug: category.slug, title: category.title, url },
    helpsWith: (treatment.concerns ?? []).filter((c) => !NOT_A_CONCERN.has(c)).slice(0, 3),
  }
}

export function categoryHit(category: CatalogCategory, score: number): SearchHit {
  const url = sectionUrl(category.slug)
  return {
    kind: 'service-category',
    title: category.title,
    summary: category.tagline || null,
    url,
    score: Math.round(score * 100) / 100,
    tags: [],
    priceFrom: null,
    duration: null,
    image: category.image || null,
    category: { slug: category.slug, title: category.title, url },
    helpsWith: [],
  }
}

export function searchCatalog(query: string, catalog: CatalogCategory[], limit = 8): SearchHit[] {
  const ideas = readQuery(query)
  const rows = catalog.flatMap((category) => {
    const section = plain(category.title)
    // Multi-visit bundles come after the single visit they repeat.
    const bundle = category.slug === 'bulk-packages' ? 0.7 : 1
    return category.treatments.map((treatment) => {
      const score = scoreFields(ideas, [
        [plain(treatment.name), 6],
        [(treatment.concerns ?? []).map(plain).join(' | '), 5],
        [section, 3],
        [plain(treatment.description), 1.5],
      ])
      return { category, treatment, score: score > 0 ? (score + (treatment.popular ? 0.5 : 0)) * bundle : 0 }
    })
  })
  return strongest(rows, limit).map((r) => treatmentHit(r.category, r.treatment, r.score))
}

export interface SearchablePost {
  slug: string
  title: string
  excerpt: string | null
  tags: string[] | null
  cover_image_url: string | null
  reading_minutes: number
}

export function searchPosts(query: string, posts: SearchablePost[], limit = 2): SearchHit[] {
  const ideas = readQuery(query)
  const rows = posts.map((post) => ({
    post,
    score: scoreFields(ideas, [
      [plain(post.title), 4],
      [(post.tags ?? []).map(plain).join(' | '), 3],
      [plain(post.excerpt ?? ''), 2],
    ]),
  }))
  return strongest(rows, limit).map(({ post, score }) => ({
    kind: 'blog',
    title: post.title,
    summary: post.excerpt,
    url: `/blog/${post.slug}`,
    score: Math.round(score * 100) / 100,
    tags: post.tags ?? [],
    priceFrom: null,
    duration: post.reading_minutes > 0 ? `${post.reading_minutes} min read` : null,
    image: post.cover_image_url,
    category: null,
    helpsWith: [],
  }))
}

/** Lays hits out like the spa's menu: one block per section, best block first, articles last. */
export function groupHits(hits: SearchHit[]): SearchGroup[] {
  const sections = new Map<string, SearchGroup>()
  const reading: SearchHit[] = []
  for (const hit of hits) {
    if (!hit.category) {
      reading.push(hit)
      continue
    }
    let group = sections.get(hit.category.slug)
    if (!group) {
      group = {
        key: hit.category.slug,
        title: hit.category.title,
        url: hit.category.url,
        image: hit.image,
        tagline: null,
        hits: [],
      }
      sections.set(hit.category.slug, group)
    }
    if (hit.kind === 'service-category') group.tagline = hit.summary
    else group.hits.push(hit)
  }
  const groups = [...sections.values()]
  if (reading.length > 0) {
    groups.push({ key: 'reading', title: 'Worth a read', url: null, image: null, tagline: null, hits: reading })
  }
  return groups
}
