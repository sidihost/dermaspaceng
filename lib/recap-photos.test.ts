import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findLocationPhoto, findTreatmentPhoto } from './recap-photos'
import { SERVICES_CATALOG } from './services-catalog'

test('the favourite treatment gets its own category photo, with or without an option', () => {
  const facial = '/images/dermaspace-facial-care-hd.jpg'
  assert.equal(findTreatmentPhoto('Deep Cleansing Facial', SERVICES_CATALOG), facial)
  assert.equal(findTreatmentPhoto('Deep Cleansing Facial — Couple session', SERVICES_CATALOG), facial)
})

test('an unknown treatment or branch still gets a Dermaspace photo', () => {
  assert.ok(findTreatmentPhoto('Retired treatment', SERVICES_CATALOG).startsWith('/images/'))
  assert.ok(findTreatmentPhoto(null, []).startsWith('/images/'))
  assert.notEqual(findLocationPhoto('Ikoyi'), findLocationPhoto('Victoria Island'))
  assert.ok(findLocationPhoto('Abuja').startsWith('/images/'))
})
