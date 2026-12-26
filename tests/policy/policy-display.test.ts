import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatPolicyDate, policyVersionLabels, policyDeliveryHints } from '../../lib/policy-display'
import type { PolicyVersion } from '../../lib/policy-types'

test('owner-facing dates retain full years and use readable Lagos dates', () => {
  assert.equal(formatPolicyDate('2027-01-15'), '15 Jan 2027')
  assert.equal(formatPolicyDate('2026-12-26T23:30:00Z'), '27 Dec 2026')
  assert.equal(formatPolicyDate(''), '—')
})
test('published history uses friendly sequential labels, not IDs or revision numbers', () => {
  const versions = [
    { id: 'opaque-second', status: 'published', publicationNumber: 8, publishedAt: '2027-01-16' },
    { id: 'opaque-draft', status: 'draft' },
    { id: 'opaque-first', status: 'published', publicationNumber: 3, publishedAt: '2027-01-15' },
  ] as PolicyVersion[]
  assert.deepEqual(policyVersionLabels(versions), { 'opaque-first': 'Version 1', 'opaque-second': 'Version 2' })
})
test('non-zero delivery counts explain confirmation and resend limits in plain language', () => {
  assert.equal(policyDeliveryHints({ pending: 0, sending: 0, sent: 0, failed: 0, skipped: 0 }).length, 0)
  const hints = policyDeliveryHints({ pending: 2, sending: 1, sent: 3, failed: 1, skipped: 2 }).join(' ')
  assert.match(hints, /may already have arrived/)
  assert.match(hints, /won’t resend them automatically/)
  assert.match(hints, /not retried automatically/)
  assert.match(hints, /does not guarantee/)
  assert.match(hints, /in-app notice/)
})
