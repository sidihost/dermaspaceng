import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  buildFirework,
  buildScallopTier,
  getDigitPath,
  getSwipeStep,
  hangLights,
} from './hero-slider'

test('a sideways swipe moves one slide, left for next and right for previous', () => {
  assert.equal(getSwipeStep(-80, 10), 1)
  assert.equal(getSwipeStep(80, -10), -1)
})

test('taps and vertical scrolling never change the slide', () => {
  assert.equal(getSwipeStep(-20, 0), 0)
  assert.equal(getSwipeStep(-60, 200), 0)
  assert.equal(getSwipeStep(70, 60), 0)
})

test('every slide has the same height, and the hero stays flat: no shadow, gradient, sparkle or zap', () => {
  const hero = readFileSync('components/home/hero.tsx', 'utf8')
  assert.match(hero, /min-h-\[671px\].*min-\[360px\]:min-h-\[556px\] sm:min-h-\[686px\].*lg:min-h-\[520px\]/)
  assert.match(hero, /min-h-\[214px\] min-\[360px\]:min-h-\[172px\]/)
  // The photos carry the brand purple themselves: no veil over anyone's face.
  assert.match(hero, /overflow-hidden bg-derma-600/)
  assert.doesNotMatch(hero, /bg-(?:black|derma-\d+)\/\d+/)
  assert.doesNotMatch(hero, /PETALS|hero-petal|FlutteringButterfly|ChevronLeft|ChevronRight|Previous slide|Next slide/)
  assert.match(hero, /aria-label="Choose a slide"/)
  assert.match(hero, /aria-pressed=\{isPaused\}/)
  assert.match(hero, /setIsPaused\(preference.matches\)/)
  assert.match(hero, /prefers-reduced-motion: reduce/)
  assert.doesNotMatch(hero, /shadow-|gradient-to|Gradient|gradient\(|Sparkle|\bZap\b|blur-/)
})

test('a firework is one path per ring, with pearls inside its radius', () => {
  const rings = buildFirework(14, 4, 100)
  assert.equal(rings.length, 4)
  assert.equal(rings[0].match(/M/g)?.length, 14)
  for (const [, x, y] of rings.join('').matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)) {
    assert.ok(Math.hypot(Number(x), Number(y)) < 110)
  }
})

test('every year can be written in lights', () => {
  for (const digit of '0123456789') assert.match(getDigitPath(digit), /^M/)
  assert.equal(getDigitPath('x'), '')
})

test('a tree skirt hangs a bauble at every join and stays symmetrical', () => {
  const tier = buildScallopTier(20, 60, -100, -40, 6)
  assert.equal(tier.joins.length, 5)
  assert.equal(tier.joins[2].x, 0)
  assert.equal(tier.garland[0].x, -tier.garland[tier.garland.length - 1].x)
})

test('a light string starts and ends near its two points and sags between them', () => {
  const string = hangLights({ x: 0, y: 0 }, { x: 100, y: 0 }, 40, 11)
  assert.equal(string.lights.length, 11)
  assert.ok(string.lights[5].y > 15)
})

test('seasonal hero artwork stays flat, and every photo slide has its files', () => {
  for (const file of ['new-year', 'christmas']) {
    const art = readFileSync(`components/home/${file}-hero-illustration.tsx`, 'utf8')
    assert.doesNotMatch(art, /shadow-|Gradient|gradient\(|Sparkle|\bZap\b|blur-|rotate\(45/)
  }
  const hero = readFileSync('components/home/hero.tsx', 'utf8')
  const files = [...hero.matchAll(/'(\/images\/hero-plum-\d[^']+)'/g)].map((m) => m[1])
  assert.equal(files.length, 3)
  assert.equal(new Set(files).size, 3)
  for (const file of files) assert.ok(existsSync(`public${file}`), file)
})
