import type { PolicyDeliveryCounts, PolicyVersion } from './policy-types'

export function formatPolicyDate(value: string): string {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T12:00:00Z` : value)
  if (!Number.isFinite(date.getTime())) return '—'
  return date.toLocaleDateString('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos',
  })
}

/** Friendly numbers are chronological, without exposing database IDs or gaps. */
export function policyVersionLabels(versions: PolicyVersion[]): Record<string, string> {
  return Object.fromEntries(versions.filter(v => v.status === 'published')
    .sort((a, b) => (a.publicationNumber ?? 0) - (b.publicationNumber ?? 0) ||
      (a.publishedAt ?? a.createdAt).localeCompare(b.publishedAt ?? b.createdAt))
    .map((v, i) => [v.id, `Version ${i + 1}`]))
}

export function policyDeliveryHints(counts: PolicyDeliveryCounts): string[] {
  const hints: string[] = []
  const emails = (n: number) => `${n.toLocaleString()} email${n === 1 ? '' : 's'}`
  if (counts.pending) hints.push(`${emails(counts.pending)} ${counts.pending === 1 ? 'is' : 'are'} waiting to be sent. Keep this page open, or choose Continue sending if delivery was interrupted.`)
  if (counts.sending) hints.push(`For ${emails(counts.sending)}, no confirmation was saved. ${counts.sending === 1 ? 'It may' : 'They may'} already have arrived. To avoid duplicates, we won’t resend them automatically. Check your email service’s delivery records.`)
  if (counts.sent) hints.push(`${emails(counts.sent)} ${counts.sent === 1 ? 'was' : 'were'} accepted by your email service. This does not guarantee inbox delivery.`)
  if (counts.failed) hints.push(`Delivery was not confirmed for ${emails(counts.failed)}. Check your email service before taking any action; these are not retried automatically.`)
  if (counts.skipped) hints.push(`${counts.skipped.toLocaleString()} account${counts.skipped === 1 ? ' was' : 's were'} not emailed because the address was not eligible or the account was no longer active. Active accounts still receive an in-app notice.`)
  return hints
}
