/**
 * Derma AI Live personas. Fish Audio reference IDs are configured on the
 * server with FISH_VOICE_<SLUG>; never guess an unheard replacement voice.
 * Names, slugs and preview lines stay stable across provider changes.
 */
export type LiveVoiceCategory = 'english' | 'yoruba'
export type LiveVoiceGender = 'female' | 'male'

export interface LiveVoice {
  /** Stable slug used in URLs / localStorage / client routing. */
  id: string
  /** Display name, localized. */
  name: string
  /** Second-line summary shown under the name on the picker card. */
  tagline: string
  /** Rendered under the card as a filter chip. */
  category: LiveVoiceCategory
  gender: LiveVoiceGender
  /** Server-configured Fish Audio reference ID; empty until approved. */
  fishReferenceId: string
  /** Short line played when the user taps the card to preview. */
  previewText: string
}

export const DERMA_LIVE_VOICES: LiveVoice[] = [
  {
    id: 'yvonne',
    name: 'Yvonne',
    tagline: 'Warm · English-speaking host',
    category: 'english',
    gender: 'female',
    fishReferenceId: '',
    previewText:
      "Hi, I'm Yvonne from Derma AI Live. Tell me about your skin today.",
  },
  {
    id: 'juwon',
    name: 'Juwon',
    tagline: 'Steady · Yoruba-flavoured English',
    category: 'yoruba',
    gender: 'male',
    fishReferenceId: '',
    previewText:
      'Ẹ n lẹ. Juwon here. Let us walk through your skin goals together.',
  },
]

/** Default voice when the viewer hasn't picked one yet. */
export const DEFAULT_LIVE_VOICE_ID: string = 'yvonne'

/** Overrides are server-only; clients send stable catalog slugs. */
function envOverrideFor(slug: string): string | undefined {
  if (typeof process === 'undefined' || !process.env) return undefined
  return process.env[`FISH_VOICE_${slug.toUpperCase()}`]?.trim() || undefined
}

/** Unknown or stale stored values fall back to the default catalog persona. */
export function resolveLiveVoice(id: string | null | undefined): LiveVoice {
  const match = DERMA_LIVE_VOICES.find((voice) => voice.id === id)
    ?? DERMA_LIVE_VOICES.find((voice) => voice.id === DEFAULT_LIVE_VOICE_ID)!
  return { ...match, fishReferenceId: envOverrideFor(match.id) ?? match.fishReferenceId }
}

/** Ordered, de-duplicated list of categories for the filter chips. */
export const LIVE_VOICE_CATEGORIES: { id: LiveVoiceCategory; label: string }[] = [
  { id: 'english', label: 'English' },
  { id: 'yoruba', label: 'Yoruba' },
]
