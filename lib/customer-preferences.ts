/**
 * The customer's own answers: skin type, concerns, treatments they enjoy and
 * their usual branch. One home for the choices, so the form, the save route,
 * Derma AI and the pages that personalise all agree on the stored words.
 *
 * `value` is what the database holds and what consultation, services, blog and
 * Derma AI match on. Never rename one: change `hint` instead.
 */
export interface PreferenceOption {
  value: string
  hint?: string
}

export const SKIN_TYPES = [
  { value: 'Oily', hint: 'Shiny all over by midday' },
  { value: 'Dry', hint: 'Often feels tight or flaky' },
  { value: 'Combination', hint: 'Oily forehead and nose, drier cheeks' },
  { value: 'Normal', hint: 'Comfortable, rarely oily or dry' },
  { value: 'Sensitive', hint: 'Stings or reacts to new products' },
] as const satisfies readonly PreferenceOption[]

export const CONCERNS = [
  { value: 'Acne', hint: 'Spots and breakouts' },
  { value: 'Aging', hint: 'Fine lines and firmness' },
  { value: 'Hyperpigmentation', hint: 'Dark spots and patches' },
  { value: 'Dullness', hint: 'Skin that looks tired' },
  { value: 'Dehydration', hint: 'Skin that needs water' },
  { value: 'Uneven Texture', hint: 'Bumps and rough areas' },
] as const satisfies readonly PreferenceOption[]

/** Drawn for this page in one style, so the six choices read as a set. */
export const TREATMENTS = [
  { value: 'Facials', image: '/images/treatments-illustrated/facials.webp' },
  { value: 'Body Treatments', image: '/images/treatments-illustrated/body-treatments.webp' },
  { value: 'Massages', image: '/images/treatments-illustrated/massages.webp' },
  { value: 'Manicure & Pedicure', image: '/images/treatments-illustrated/manicure-pedicure.webp' },
  { value: 'Waxing', image: '/images/treatments-illustrated/waxing.webp' },
  { value: 'Laser', image: '/images/treatments-illustrated/laser.webp' },
] as const

export const BRANCHES = [
  { value: 'Victoria Island', hint: '237B Muri Okunola Street', image: '/images/spaces-hd/vi-reception-area.jpg', position: '50% 30%' },
  { value: 'Ikoyi', hint: '9 Agbeke Rotinwa Close, Dolphin Estate', image: '/images/spaces-hd/ikoyi-reception.jpg', position: '60% 50%' },
] as const

export interface CustomerPreferences {
  skinType: string
  concerns: string[]
  preferredServices: string[]
  preferredLocation: string
}

export type PreferencePatch = Partial<CustomerPreferences>

export const EMPTY_PREFERENCES: CustomerPreferences = {
  skinType: '',
  concerns: [],
  preferredServices: [],
  preferredLocation: '',
}

/** Other words for the same answer, as Derma AI or an older form may have saved them. */
const SAME_AS: Record<string, string> = {
  ageing: 'Aging',
  'anti-aging': 'Aging',
  'anti-ageing': 'Aging',
  'acne & breakouts': 'Acne',
  facial: 'Facials',
  'facial treatments': 'Facials',
  'body treatment': 'Body Treatments',
  massage: 'Massages',
  'nail care': 'Manicure & Pedicure',
  nails: 'Manicure & Pedicure',
  wax: 'Waxing',
  vi: 'Victoria Island',
}

const KNOWN = new Map(
  [...SKIN_TYPES, ...CONCERNS, ...TREATMENTS, ...BRANCHES].map((o) => [o.value.toLowerCase(), o.value as string]),
)

/** The stored wording for an answer. Anything we do not recognise is kept as it was written. */
export function canonicalAnswer(raw: string): string {
  const text = raw.trim()
  const key = text.toLowerCase()
  return KNOWN.get(key) ?? SAME_AS[key] ?? text
}

export function canonicalAnswers(raw: readonly string[] | null | undefined): string[] {
  return [...new Set((raw ?? []).map(canonicalAnswer).filter(Boolean))]
}

export function toCustomerPreferences(raw: Partial<Record<keyof CustomerPreferences, unknown>> | null | undefined): CustomerPreferences {
  const text = (v: unknown) => (typeof v === 'string' ? canonicalAnswer(v) : '')
  const list = (v: unknown) =>
    Array.isArray(v) ? canonicalAnswers(v.filter((x): x is string => typeof x === 'string')) : []
  return {
    skinType: text(raw?.skinType),
    concerns: list(raw?.concerns),
    preferredServices: list(raw?.preferredServices),
    preferredLocation: text(raw?.preferredLocation),
  }
}

const same = (a: string | string[], b: string | string[]) =>
  Array.isArray(a) && Array.isArray(b)
    ? a.length === b.length && a.every((v) => b.includes(v))
    : a === b

/** Only what changed, so one save never overwrites an answer changed somewhere else. */
export function changedPreferences(from: CustomerPreferences, to: CustomerPreferences): PreferencePatch {
  return Object.fromEntries(
    (Object.keys(EMPTY_PREFERENCES) as (keyof CustomerPreferences)[])
      .filter((key) => !same(from[key], to[key]))
      .map((key) => [key, to[key]]),
  )
}

export function answeredCount(p: CustomerPreferences): number {
  return [p.skinType, p.concerns.length, p.preferredServices.length, p.preferredLocation].filter(Boolean).length
}

const MAX_TEXT = 50
const MAX_ITEMS = 20

/**
 * Reads a save request. A field that is missing stays as it is in the
 * database; an empty one clears the answer. Returns null when anything sent
 * has the wrong shape, so bad input is refused instead of half saved.
 */
export function readPreferencePatch(body: unknown): PreferencePatch | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const input = body as Record<string, unknown>
  const patch: PreferencePatch = {}
  for (const key of ['skinType', 'preferredLocation'] as const) {
    const value = input[key]
    if (value === undefined) continue
    if (value !== null && (typeof value !== 'string' || value.trim().length > MAX_TEXT)) return null
    patch[key] = canonicalAnswer((value as string | null) ?? '')
  }
  for (const key of ['concerns', 'preferredServices'] as const) {
    const value = input[key]
    if (value === undefined) continue
    if (value === null) {
      patch[key] = []
      continue
    }
    if (!Array.isArray(value) || value.length > MAX_ITEMS) return null
    if (!value.every((v) => typeof v === 'string' && v.trim().length <= MAX_TEXT)) return null
    patch[key] = canonicalAnswers(value as string[])
  }
  return patch
}

const IN_A_PACKAGE: Record<string, RegExp> = {
  Facials: /facial/i,
  'Body Treatments': /scrub|steam|hammam|body glow/i,
  Massages: /massage/i,
  'Manicure & Pedicure': /mani|pedi/i,
  Waxing: /wax/i,
  Laser: /laser/i,
}

/** The customer's treatments that one line of a package covers, e.g. "Deep Cleansing Facial". */
export function tastesInFeature(feature: string, services: readonly string[]): string[] {
  return services.filter((s) => IN_A_PACKAGE[s]?.test(feature))
}
