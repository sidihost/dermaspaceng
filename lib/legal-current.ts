import { CURRENT_LEGAL_VERSION } from './legal'

export interface CurrentLegalState {
  version: string
  acceptanceVersion: string
  acceptanceEffectiveDate: string
  acceptanceSummary: string
  effectiveDate: string
  summary: string
  requireAcceptance: boolean
  acceptanceDocuments?: { slug: string; title: string; excerpt: string }[]
}

/** Same legal pack as before policy publishing was installed. */
export const FALLBACK_LEGAL_STATE: CurrentLegalState = {
  version: CURRENT_LEGAL_VERSION,
  acceptanceVersion: CURRENT_LEGAL_VERSION,
  acceptanceEffectiveDate: CURRENT_LEGAL_VERSION,
  acceptanceSummary: '',
  effectiveDate: CURRENT_LEGAL_VERSION,
  summary: '',
  requireAcceptance: true,
}

export async function fetchCurrentLegalState(): Promise<CurrentLegalState> {
  const response = await fetch('/api/legal/current', { cache: 'no-store' })
  if (!response.ok) throw new Error('Could not load current legal policies')
  return response.json()
}

/** Pin document links to the pack the user is actually accepting. */
export function legalDocumentHref(href: string, version: string): string {
  return `${href}?version=${encodeURIComponent(version)}`
}
