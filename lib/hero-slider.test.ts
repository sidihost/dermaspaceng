import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { getSwipeStep, getThumbnailOrigin } from './hero-slider'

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
