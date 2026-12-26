export const POLICY_SLUGS = ['terms', 'privacy', 'derma-ai-terms'] as const
export type PolicySlug = typeof POLICY_SLUGS[number]
export type PolicySection = { heading: string; body: string }
export type PolicyDocument = { slug: PolicySlug; title: string; sections: PolicySection[] }
export type PolicyDeliveryCounts = { pending: number; sending: number; sent: number; failed: number; skipped: number }
export type PolicyVersion = {
  id: string
  version: string
  revision: number
  status: 'draft' | 'published'
  documents: PolicyDocument[]
  summary: string
  effectiveDate: string
  requireAcceptance: boolean
  createdAt: string
  publishedAt: string | null
  publicationNumber?: number
  delivery?: PolicyDeliveryCounts
}
export type PolicyDraftInput = {
  id?: string
  revision?: number
  documents: PolicyDocument[]
  summary: string
  effectiveDate: string
  requireAcceptance: boolean
}

/** Plain text only: React text nodes and escaped email strings render this safely. */
export function validatePolicyDraft(value: unknown): PolicyDraftInput {
  if (!value || typeof value !== 'object') throw new Error('Enter the policy details.')
  const v = value as Record<string, unknown>
  const text = (s: unknown, name: string, max: number) => {
    if (typeof s !== 'string' || !s.trim() || s.length > max || s.includes('\0')) {
      throw new Error(`${name} is required and must be at most ${max.toLocaleString()} characters.`)
    }
    return s.trim()
  }
  const effectiveDate = text(v.effectiveDate, 'Effective date', 10)
  const parsedDate = new Date(`${effectiveDate}T12:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate) ||
      !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== effectiveDate) {
    throw new Error('Choose a valid effective date (YYYY-MM-DD).')
  }
  if (typeof v.requireAcceptance !== 'boolean') throw new Error('Choose whether users must accept again.')
  if (!Array.isArray(v.documents) || v.documents.length !== 3) throw new Error('Include all three policies.')
  const seen = new Set<string>()
  const documents = v.documents.map((d: Record<string, unknown>): PolicyDocument => {
    if (!d || !POLICY_SLUGS.includes(d.slug as PolicySlug) || seen.has(String(d.slug))) {
      throw new Error('Include Terms, Privacy Policy and Derma AI Terms exactly once.')
    }
    seen.add(String(d.slug))
    if (!Array.isArray(d.sections) || !d.sections.length || d.sections.length > 120) {
      throw new Error('Each policy needs between 1 and 120 sections.')
    }
    return {
      slug: d.slug as PolicySlug,
      title: text(d.title, 'Policy title', 160),
      sections: d.sections.map((s: Record<string, unknown>) => ({
        heading: text(s?.heading, 'Section heading', 240),
        body: text(s?.body, 'Section text', 40_000),
      })),
    }
  })
  if (JSON.stringify(documents).length > 800_000) throw new Error('Policy text is too long (800,000 characters maximum).')
  if (v.id !== undefined && (typeof v.id !== 'string' || !/^[a-f0-9-]{36}$/.test(v.id))) {
    throw new Error('Invalid draft ID.')
  }
  if (v.id && (!Number.isSafeInteger(v.revision) || Number(v.revision) < 1)) throw new Error('Reload this draft before saving.')
  return {
    id: v.id as string | undefined,
    revision: v.revision as number | undefined,
    documents,
    summary: text(v.summary, 'What changed', 4_000),
    effectiveDate,
    requireAcceptance: v.requireAcceptance,
  }
}
