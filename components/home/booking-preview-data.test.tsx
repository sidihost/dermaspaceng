import test from 'node:test'
import assert from 'node:assert/strict'
import { exampleTreatments } from './booking-preview-data'
import type { CatalogCategory } from '@/lib/services-catalog'

const catalog: CatalogCategory[] = [{
  slug: 'care', title: 'Care', tagline: '', description: '', image: '/care.jpg',
  treatments: [
    { id: 'restricted', name: 'Other branch only', duration: '30 mins', priceFrom: 10, popular: true, availableLocations: ['other'], description: '' },
    { id: 'variant', name: 'A treatment', duration: '60 mins', priceFrom: 100, description: '', variants: [{ id: 'long', label: 'Long session', duration: '90 mins', price: 150 }] },
  ],
}]

test('examples respect branch restrictions and carry the actual bookable variant', () => {
  const [item] = exampleTreatments(catalog, 'test')
  assert.equal(item.treatmentId, 'variant')
  assert.equal(item.variantId, 'long')
  assert.equal(item.variantLabel, 'Long session')
  assert.equal(item.priceKobo, 15000)
  assert.equal(item.duration, 90)
  assert.equal(item.image, '/care.jpg')
  assert.equal(exampleTreatments(catalog, 'other')[0].treatmentId, 'restricted')
})

test('examples follow edited catalog prices and handle an empty catalogue', () => {
  assert.deepEqual(exampleTreatments([], 'test'), [])
  assert.deepEqual(exampleTreatments([{ ...catalog[0], treatments: [] }], 'test'), [])
  const updated = structuredClone(catalog)
  updated[0].treatments[1].variants![0].price = 175
  assert.equal(exampleTreatments(updated, 'test')[0].priceKobo, 17500)
  assert.equal(exampleTreatments([{ ...catalog[0], image: '' }], 'test')[0].image, '')
})
