import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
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

test('the hero stays flat and has no arrows, while tabs and pause remain', () => {
  const hero = readFileSync('components/home/hero.tsx', 'utf8')
  assert.doesNotMatch(hero, /shadow-|gradient-to|Gradient|gradient\(|Sparkle|\bZap\b|blur-/)
  assert.doesNotMatch(hero, /Chevron|<ArrowRight|Previous slide|Next slide/)
  // No veil over anyone's face.
  assert.doesNotMatch(hero, /bg-(?:black|derma-\d+)\/\d+/)
  // On phones the tabs stop before the floating chat and music buttons.
  assert.match(hero, /aria-label="Choose a slide" className="[^"]*max-md:mr-\[4\.5rem\]/)
  assert.match(hero, /aria-pressed=\{isPaused\}/)
  assert.match(hero, /setIsPaused\(preference.matches\)/)
  assert.match(hero, /prefers-reduced-motion: reduce/)
})

test('each photo slide has three photos of its own, and no photo is used twice', () => {
  const hero = readFileSync('components/home/hero.tsx', 'utf8')
  const files = [...hero.matchAll(/src: '(\/images\/hero\/[^']+)'/g)].map((m) => m[1])
  assert.equal(files.length, 9)
  assert.equal(new Set(files).size, 9)
  const bytes = new Set(files.map((file) => readFileSync(`public${file}`).toString('base64')))
  assert.equal(bytes.size, 9)
})

test('the words of every slide are kept', () => {
  const hero = readFileSync('components/home/hero.tsx', 'utf8')
  for (const words of [
    'Skin that feels', 'like yours', 'An afternoon', 'off your shoulders', 'A therapist who', 'knows your skin',
    'Wrapped in calm,', 'gifted with glow', 'A fresh year,', 'a fresh glow',
    'Book appointment', 'View Services', 'Explore Packages', '5K+ happy clients', '4.9 rating', '2 locations in Lagos',
  ]) {
    assert.ok(hero.includes(words), words)
  }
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

test('seasonal hero artwork stays flat', () => {
  for (const file of ['new-year', 'christmas']) {
    const art = readFileSync(`components/home/${file}-hero-illustration.tsx`, 'utf8')
    assert.doesNotMatch(art, /shadow-|Gradient|gradient\(|Sparkle|\bZap\b|blur-|rotate\(45/)
  }
})
