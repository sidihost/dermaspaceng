import { sectionUrl } from './service-search'
import type { CatalogCategory, CatalogTreatment } from './services-catalog'
import type { CustomerPreferences } from './customer-preferences'

/** A real treatment from the price list, and the customer's own answer that put it there. */
export interface TreatmentPick {
  id: string
  categorySlug: string
  name: string
  duration: string
  priceFrom: number
  href: string
  reason: string
}

type Answer = { says: string; match: (treatment: CatalogTreatment) => boolean; weight: number }

const tagged = (pattern: RegExp) => (t: CatalogTreatment) => (t.concerns ?? []).some((c) => pattern.test(c))

const FOR_CONCERN: Record<string, [string, RegExp]> = {
  Acne: ['acne', /acne|breakout|blackhead/i],
  Aging: ['fine lines', /fine line|ageing|aging/i],
  Hyperpigmentation: ['dark spots', /pigment|melasma|sun damage|uneven tone/i],
  Dullness: ['dull skin', /dull|brighten/i],
  Dehydration: ['dehydrated skin', /dehydrat/i],
  'Uneven Texture': ['uneven texture', /texture|smoothness|acne scars/i],
}

const FOR_SKIN: Record<string, RegExp> = {
  Oily: /oily skin|congested/i,
  Dry: /dry skin|dehydrat/i,
  Combination: /all skin types|congested/i,
  Normal: /all skin types|general rejuvenation/i,
  Sensitive: /sensitive skin|all skin types/i,
}

const SKIN_CATEGORIES = ['facial-treatments', 'dermaspace-peels']

/** Never suggested to someone who told us their skin reacts easily, and never first for anyone else. */
const STRONG = /peel|microneedling|acnelan|cosmelan/i
/** For one kind of visit only, or not a treatment by itself. */
const SPECIAL = /consultation|add-on|hairline|gentleman|pregnan|partum|new mum|teen|bulk/i

const IN_SERVICE: Record<string, (slug: string, t: CatalogTreatment) => boolean> = {
  Facials: (slug) => slug === 'facial-treatments',
  'Body Treatments': (slug, t) => slug === 'body-treatments' && !/massage|reflexology/i.test(t.name),
  Massages: (slug, t) => slug === 'body-treatments' && /massage|reflexology/i.test(t.name),
  'Manicure & Pedicure': (slug) => slug === 'nail-care',
  Waxing: (slug) => slug === 'waxing',
  Laser: (slug) => slug === 'laser-hair-removal',
}

const BRANCH_ID: Record<string, string> = { 'Victoria Island': 'vi', Ikoyi: 'ikoyi' }

function answersAboutSkin({ skinType, concerns }: CustomerPreferences): Answer[] {
  const answers: Answer[] = concerns.map((concern) => {
    const known = FOR_CONCERN[concern]
    if (known) return { says: known[0], match: tagged(known[1]), weight: 3 }
    const own = concern.toLowerCase()
    return { says: own, match: (t) => (t.concerns ?? []).some((c) => c.toLowerCase().includes(own)), weight: 3 }
  })
  const skin = FOR_SKIN[skinType]
  if (skin) answers.push({ says: `${skinType.toLowerCase()} skin`, match: tagged(skin), weight: 2 })
  return answers
}

/** Sections without their own page go to the booking menu, which lists them all. */
function treatmentUrl(slug: string, id: string): string {
  const page = sectionUrl(slug)
  return page.startsWith('/services/') ? `${page}#${id}` : page
}

/**
 * Picks from the live price list. Skin answers lead, then a favourite from
 * each kind of treatment the customer enjoys. Once an answer is covered it
 * counts for less, so the picks are not four versions of one facial. Peels
 * and needling rank below a facial that covers the same answer.
 */
export function recommendTreatments(catalog: CatalogCategory[], preferences: CustomerPreferences, limit = 6): TreatmentPick[] {
  const branch = BRANCH_ID[preferences.preferredLocation]
  const all = catalog.flatMap((category) =>
    category.treatments
      .filter((t) => !SPECIAL.test(t.name))
      .filter((t) => !branch || !t.availableLocations?.length || t.availableLocations.includes(branch))
      .map((t) => ({ slug: category.slug, t })),
  )
  const answers = answersAboutSkin(preferences)
  const tastes = preferences.preferredServices.filter((s) => IN_SERVICE[s])
  const picks: TreatmentPick[] = []
  const add = ({ slug, t }: (typeof all)[number], reason: string) =>
    picks.push({
      id: t.id, categorySlug: slug, name: t.name, duration: t.duration, priceFrom: t.priceFrom,
      href: treatmentUrl(slug, t.id), reason,
    })

  const facial = all.filter(({ slug, t }) =>
    SKIN_CATEGORIES.includes(slug) && !(preferences.skinType === 'Sensitive' && STRONG.test(t.name)))
  const covered = new Set<string>()
  // Leave a place for each kind of treatment they enjoy, up to half the list.
  const forSkin = limit - Math.min(tastes.length, Math.floor(limit / 2))
  while (picks.length < forSkin) {
    const best = facial
      .filter(({ t }) => !picks.some((p) => p.id === t.id))
      .map((item) => {
        const hits = answers.filter((a) => a.match(item.t))
        const score = hits.reduce((sum, a) => sum + a.weight * (covered.has(a.says) ? 0.3 : 1), 0)
        return { item, hits, score: score && score * (STRONG.test(item.t.name) ? 0.5 : 1) + (item.t.popular ? 0.5 : 0) }
      })
      .sort((a, b) => b.score - a.score)[0]
    if (!best?.score) break
    best.hits.forEach((a) => covered.add(a.says))
    add(best.item, `For ${best.hits.slice(0, 2).map((a) => a.says).join(' and ')}`)
  }

  // One from each kind they enjoy, then a second round while there is room.
  for (let round = 0; round < limit && picks.length < limit && tastes.length > 0; round++) {
    const before = picks.length
    for (const taste of tastes) {
      if (picks.length >= limit) break
      const options = all.filter(({ slug, t }) => IN_SERVICE[taste](slug, t) && !picks.some((p) => p.id === t.id))
        .filter(({ t }) => !(preferences.skinType === 'Sensitive' && STRONG.test(t.name)))
      const next = options.find(({ t }) => t.popular) ?? options[0]
      if (next) add(next, `You enjoy ${taste.toLowerCase()}`)
    }
    if (picks.length === before) break
  }
  return picks
}

/** The customer's answers as one phrase: "acne, dark spots and combination skin". */
export function describeAnswers(preferences: CustomerPreferences): string {
  const says = [
    ...new Set([
      ...answersAboutSkin(preferences).map((a) => a.says),
      ...preferences.preferredServices.filter((s) => IN_SERVICE[s]).map((s) => s.toLowerCase()),
    ]),
  ]
  return says.length > 1 ? `${says.slice(0, -1).join(', ')} and ${says.at(-1)}` : (says[0] ?? 'you')
}
