import assert from 'node:assert/strict'
import { existsSync, readFileSync, statSync } from 'node:fs'
import test from 'node:test'
import {
  BACK_PICTURE,
  CARBON_LAYER,
  FIGURE_PICTURES,
  HANDPIECE_PICTURE,
  PEEL_PICTURE,
  SMOKE_PUFF,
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

test('every smoke picture exists and stays light', () => {
  const css = readFileSync('components/laser/smoke.module.css', 'utf8')
  const smoke = new Set([SMOKE_PUFF, ...[...css.matchAll(/url\('([^']+)'\)/g)].map((match) => match[1])])
  assert.equal(smoke.size, 4)
  for (const src of smoke) {
    assert.ok(existsSync(`public${src}`), `missing ${src}`)
    assert.ok(statSync(`public${src}`).size < 100_000, `${src} is too heavy for a phone`)
  }
})
