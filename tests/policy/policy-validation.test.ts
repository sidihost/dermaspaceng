import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validatePolicyDraft, POLICY_SLUGS } from '../../lib/policy-types'
const input = () => ({
  documents: POLICY_SLUGS.map(slug => ({ slug, title: slug, sections: [{ heading: 'One', body: '<script>alert(1)</script>' }] })),
  summary: 'What changed', effectiveDate: '2027-01-01', requireAcceptance: true,
})
test('accepts only the complete three-document plain-text pack', () => {
  assert.equal(validatePolicyDraft(input()).documents[0].sections[0].body, '<script>alert(1)</script>')
  assert.throws(() => validatePolicyDraft({ ...input(), documents: input().documents.slice(1) }), /all three/)
  const duplicate = input()
  duplicate.documents[1].slug = 'terms'
  assert.throws(() => validatePolicyDraft(duplicate), /exactly once/)
})
test('validates real calendar dates and explicit acceptance choice', () => {
  for (const effectiveDate of ['2027-02-29', '2027-13-01', 'bad', '2027-04-31']) {
    assert.throws(() => validatePolicyDraft({ ...input(), effectiveDate }), /valid effective date/)
  }
  assert.throws(() => validatePolicyDraft({ ...input(), requireAcceptance: 'false' }), /whether/)
  assert.equal(validatePolicyDraft({ ...input(), requireAcceptance: false }).requireAcceptance, false)
})
test('enforces content limits and optimistic draft revision', () => {
  assert.throws(() => validatePolicyDraft({ ...input(), summary: 'x'.repeat(4001) }), /4,000/)
  assert.throws(() => validatePolicyDraft({ ...input(), summary: '' }), /required/)
  assert.throws(() => validatePolicyDraft({ ...input(), id: 'not-an-id' }), /Invalid draft/)
  assert.throws(() => validatePolicyDraft({ ...input(), id: '11111111-1111-1111-1111-111111111111' }), /Reload/)
})
