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

const hero = readFileSync('components/home/hero.tsx', 'utf8')

test('the approved original photos, veil, petals and arrow controls are restored', () => {
  assert.deepEqual([...hero.matchAll(/image: '(\/images\/hero-\d.jpg)'/g)].map((m) => m[1]),
    ['/images/hero-1.jpg', '/images/hero-2.jpg', '/images/hero-3.jpg'])
  for (const file of ['hero-1.jpg', 'hero-2.jpg', 'hero-3.jpg']) {
    assert.ok(existsSync(`public/images/${file}`), file)
  }
  assert.doesNotMatch(hero, /FlyerSlideArt|flyer:/)
  for (const original of ['object-[center_28%]', 'bg-[#240933]/48', 'hero-petal',
    'Previous slide', 'Next slide', 'Hero slide pagination', 'AnimatedText']) {
    assert.ok(hero.includes(original), original)
  }
  assert.match(hero, /onClick=\{prevSlide\}/)
  assert.match(hero, /onClick=\{nextSlide\}/)
  assert.match(hero, /getSwipeStep\(touch.clientX - start.x, touch.clientY - start.y\)/)
  assert.match(hero, /setIsPaused\(preference.matches\)/)
  const css = readFileSync('app/globals.css', 'utf8')
  for (const name of ['hero-petal', 'hero-char-in', 'hero-draw', 'hero-tick-pulse']) {
    assert.ok(css.includes(`@keyframes ${name}`), name)
  }
})

test('seasonal slides retain their main stage and copy layout, separate from restored photos', () => {
  assert.match(hero, /active.festive \? \(/)
  assert.match(hero, /className="hero-stage relative"/)
  assert.match(hero, /-bottom-\[73px\]/)
  assert.match(hero, /year=\{newYearEdition.targetYear\}/)
  assert.match(hero, /max-md:top-6/)
  assert.match(hero, /seasonalSlide === 'new-year' \? buildNewYearSlide\(newYearEdition.targetYear\)/)
})

test('the words of every slide are kept letter for letter', () => {
  for (const words of [
    "eyebrow: 'Skin Care'", "title: 'Skin that feels'", "highlight: 'like yours'",
    "'Facials, peels and treatments for Lagos weather and Lagos skin. No gimmicks, just results you can see.'",
    "eyebrow: 'Body & Spa'", "title: 'An afternoon'", "highlight: 'off your shoulders'",
    "'Massages, scrubs and steam in a quiet room. You walk out lighter than you walked in.'",
    "eyebrow: 'Therapy'", "title: 'A therapist who'", "highlight: 'knows your skin'",
    "'We listen first, recommend second, and build a plan that fits your life.'",
    "eyebrow: 'Christmas at Dermaspace'", "title: 'Wrapped in calm,'", "highlight: 'gifted with glow'",
    "'Treat yourself or someone special to restorative spa rituals, festive packages, and gift cards this season.'",
    "eyebrow: 'New Year at Dermaspace'", "title: 'A fresh year,'", "highlight: 'a fresh glow'",
    'rested and radiant. Book your first facial, massage or spa package of the year.',
    'Book Appointment', "'View Services'", "'Explore Packages'", 'Happy Clients', '4.9 Rating',
    '2 Locations in Lagos', 'Dermaspace · Estd. 2019',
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

test('the seasonal scenes and the slider use the brand plum, never the washed-out lilac', () => {
  assert.match(hero, /overflow-hidden bg-derma-600/)
  const washedOut = /#(?:7A5484|8B6496|9F78AA|5A3A64|6B4775|B794C1)/i
  assert.doesNotMatch(hero, washedOut)
  for (const file of ['new-year', 'christmas']) {
    const art = readFileSync(`components/home/${file}-hero-illustration.tsx`, 'utf8')
    assert.match(art, /bg-\[#40144D\]/, `${file} keeps its deep plum night`)
    assert.doesNotMatch(art, washedOut)
  }
})

test('seasonal hero artwork stays flat', () => {
  for (const file of ['new-year', 'christmas']) {
    const art = readFileSync(`components/home/${file}-hero-illustration.tsx`, 'utf8')
    assert.doesNotMatch(art, /shadow-|Gradient|gradient\(|Sparkle|\bZap\b|blur-|rotate\(45/)
  }
})
