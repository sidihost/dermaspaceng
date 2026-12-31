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

test('the hero stays flat and has no slider arrows, while tabs and pause remain', () => {
  assert.doesNotMatch(hero, /shadow-|gradient-to|Gradient|gradient\(|Sparkle|\bZap\b|blur-/)
  assert.doesNotMatch(hero, /Chevron|Previous slide|Next slide/)
  // On phones the tabs stop before the floating chat and music buttons.
  assert.match(hero, /aria-label="Choose a slide" className="[^"]*max-md:mr-\[4\.5rem\]/)
  assert.match(hero, /aria-pressed=\{isPaused\}/)
  assert.match(hero, /setIsPaused\(preference.matches\)/)
  assert.match(hero, /prefers-reduced-motion: reduce/)
})

const flyerArt = readFileSync('components/home/flyer-slide-art.tsx', 'utf8')
const css = readFileSync('app/globals.css', 'utf8')
const sliderCss = css.slice(css.indexOf('/* Homepage slider.'), css.indexOf('/* Hero headline:'))

test('each photo slide is its own flyer, with people and a still life that exist', () => {
  assert.deepEqual([...hero.matchAll(/flyer: '([^']+)'/g)].map((m) => m[1]), ['skin', 'body', 'therapy'])
  const files = [...flyerArt.matchAll(/src: '([^']+)'/g)].map((m) => m[1])
  assert.equal(new Set(files).size, 6)
  for (const file of files) assert.ok(existsSync(`public${file}`), file)
})

test('the flyers stay flat, in brand colours, with nothing laid over the people', () => {
  assert.ok(sliderCss.length > 0)
  for (const code of [flyerArt, sliderCss]) {
    assert.doesNotMatch(code, /shadow-|box-shadow|drop-shadow|gradient\(|Gradient|mask-image|filter:|blend|Sparkle|\bZap\b|blur/)
  }
  assert.doesNotMatch(hero, /bg-(?:black|derma-\d+)\/\d+/)
  assert.match(sliderCss, /\.flyer-canvas \{[^}]*background: var\(--color-derma-600\)/)
  assert.match(sliderCss, /\.flyer \{ background: var\(--color-derma-800\); \}/)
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
