import assert from 'node:assert/strict'
import test from 'node:test'
import { SERVICES_CATALOG } from '@/lib/services-catalog'
import { matchingTreatments } from './matching-treatments'

test('booking search narrows the available treatments without altering their prices or options', () => {
  const catalog = structuredClone(SERVICES_CATALOG)
  const facial = catalog.find((category) => category.slug === 'facial-treatments')!
  const pick = facial.treatments.find((t) => t.id === 'signature-facial-rejuvenation')!
  const results = matchingTreatments(catalog, '  Signature FACIAL ')
  assert.ok(results.flatMap((category) => category.treatments).includes(pick))
  assert.ok(results.every((category) => category.treatments.every((t) => /signature facial/i.test(t.name))))
  assert.deepEqual(catalog, SERVICES_CATALOG)
  assert.equal(matchingTreatments(catalog, '  '), catalog)
})

test('booking search never restores treatments excluded by the branch', () => {
  const category = SERVICES_CATALOG[0]
  const branch = [{ ...category, treatments: category.treatments.slice(0, 1) }]
  assert.deepEqual(matchingTreatments(branch, category.title), branch)
  assert.deepEqual(matchingTreatments(branch, 'not a service'), [])
  assert.deepEqual(matchingTreatments([], category.title), [])
})
