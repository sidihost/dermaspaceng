import assert from 'node:assert/strict'
import { existsSync, statSync } from 'node:fs'
import test from 'node:test'
import {
  BACK_PICTURE,
  CARBON_LAYER,
  FIGURE_PICTURES,
  HANDPIECE_PICTURE,
  PEEL_PICTURE,
  unlit,
} from './laser-pictures'

const figures = Object.values(FIGURE_PICTURES).flatMap((person) => Object.values(person))
const files = [BACK_PICTURE.src, PEEL_PICTURE.src, CARBON_LAYER, HANDPIECE_PICTURE, ...figures, ...figures.map(unlit)]

test('every laser picture exists, appears once and stays light', () => {
  for (const src of files) {
    assert.ok(existsSync(`public${src}`), `missing ${src}`)
    assert.ok(statSync(`public${src}`).size < 200_000, `${src} is too heavy for a phone`)
  }
  assert.equal(new Set(files).size, files.length)
})

test('generated pictures are never described as the clinic, its staff or its clients', () => {
  for (const { alt } of [BACK_PICTURE, PEEL_PICTURE]) {
    assert.ok(alt.length > 20)
    assert.doesNotMatch(alt, /dermaspace|our |client/i)
  }
})
