import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import test from 'node:test'
import {
  AREA_PICTURES,
  CARBON_LASER_PICTURE,
  FULL_BODY_PICTURE,
  HERO_PICTURE,
  TREATMENT_PICTURES,
} from './laser-pictures'

const all = [
  HERO_PICTURE,
  CARBON_LASER_PICTURE,
  FULL_BODY_PICTURE,
  ...Object.values(TREATMENT_PICTURES),
  ...Object.values(AREA_PICTURES).flatMap((area) => [area.women, area.men]),
]

test('every laser picture exists and appears once', () => {
  for (const { src } of all) assert.ok(existsSync(`public${src}`), `missing ${src}`)
  assert.equal(new Set(all.map((p) => p.src)).size, all.length)
})

test('generated pictures are never described as the clinic, its staff or its clients', () => {
  for (const { alt } of all) {
    assert.ok(alt.length > 20)
    assert.doesNotMatch(alt, /dermaspace|our |client/i)
  }
})
