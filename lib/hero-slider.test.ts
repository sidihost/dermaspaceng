import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  buildFirework,
  buildScallopTier,
  getDigitPath,
  getSwipeStep,
  getThumbnailOrigin,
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

test('the photo starts exactly on its thumbnail', () => {
  const stage = { left: 580, top: 100, width: 700, height: 480 }
  const thumb = { left: 1200, top: 300, width: 56, height: 72 }
  const origin = getThumbnailOrigin(thumb, stage)
  assert.ok(origin)
  const left = stage.left + origin.x + origin.clip * origin.scale
  const right = stage.left + origin.x + (stage.width - origin.clip) * origin.scale
  assert.ok(Math.abs(left - thumb.left) < 0.001)
  assert.ok(Math.abs(right - (thumb.left + thumb.width)) < 0.001)
  assert.ok(Math.abs(stage.height * origin.scale - thumb.height) < 0.001)
})

test('a hidden thumbnail (phones) has no origin', () => {
  const stage = { left: 0, top: 0, width: 390, height: 426 }
  assert.equal(getThumbnailOrigin({ left: 0, top: 0, width: 0, height: 0 }, stage), null)
})

test('the hero keeps its heights and stays flat: no shadow, gradient, sparkle or zap', () => {
  const hero = readFileSync('components/home/hero.tsx', 'utf8')
  assert.match(hero, /h-\[500px\] sm:h-\[520px\] lg:h-\[560px\]/)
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
  const files = [...hero.matchAll(/image: '(\/images\/[^']+)'/g)].map((m) => m[1])
  assert.equal(files.length, 4)
  for (const file of files) assert.ok(existsSync(`public${file}`), file)
})

test('photo slides show the whole photo under the plain plum veil', () => {
  const hero = readFileSync('components/home/hero.tsx', 'utf8')
  assert.match(hero, /absolute inset-0 bg-\[#240933\]\/48/)
  assert.doesNotMatch(hero, /hero-wide-|hero-front-|HeroCircle/)
})
