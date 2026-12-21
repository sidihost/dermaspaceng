import test from 'node:test'
import assert from 'node:assert/strict'
import {
  computeSanctuaryViewport,
  generateFestiveSnowflakes,
  computeLaserPulseRings,
  generateWreathLeaves,
  generateArchSnow,
} from './christmas-hero-math'

test('computeSanctuaryViewport adapts cleanly across mobile, tablet, and desktop', () => {
  const mobile = computeSanctuaryViewport(390, 480)
  assert.equal(mobile.isCompact, true)
  assert.equal(mobile.showFullSanctuary, false)
  assert.ok(mobile.flakeCount > 0 && mobile.flakeCount <= 10)

  const tablet = computeSanctuaryViewport(768, 520)
  assert.equal(tablet.isCompact, false)
  assert.equal(tablet.showFullSanctuary, true)

  const desktop = computeSanctuaryViewport(1440, 560)
  assert.equal(desktop.isCompact, false)
  assert.equal(desktop.showFullSanctuary, true)
  assert.ok(desktop.flakeCount >= tablet.flakeCount)
  assert.ok(desktop.archRightPercent >= 6 && desktop.archRightPercent <= 10)
})

test('generateFestiveSnowflakes is deterministic, bounded, and brand-toned', () => {
  const first = generateFestiveSnowflakes(16)
  const second = generateFestiveSnowflakes(16)
  assert.equal(first.length, 16)
  assert.deepEqual(first, second)

  for (const flake of first) {
    assert.ok(flake.xPercent >= 10 && flake.xPercent <= 96)
    assert.ok(flake.sizePx >= 4 && flake.sizePx <= 16)
    assert.ok(flake.durationSec >= 10)
    assert.ok(['crystal', 'dot'].includes(flake.variant))
    assert.ok(['white', 'lilac', 'orchid'].includes(flake.tone))
  }
})

test('computeLaserPulseRings produces evenly staggered ring delays', () => {
  const rings = computeLaserPulseRings(3, 3.0)
  assert.equal(rings.length, 3)
  assert.deepEqual(
    rings.map((r) => r.delaySec),
    [0, 1, 2],
  )
  for (const ring of rings) {
    assert.equal(ring.durationSec, 3.0)
    assert.ok(ring.baseRadius >= 18)
  }
})

test('generateWreathLeaves builds five deterministic rings around the wreath centre', () => {
  const leaves = generateWreathLeaves(240, 180, 82)
  assert.equal(leaves.length, 150)
  assert.deepEqual(leaves, generateWreathLeaves(240, 180, 82))
  assert.equal(leaves.filter((l) => l.tone === 'back').length, 60)
  assert.equal(leaves.filter((l) => l.tone === 'mid').length, 60)
  assert.equal(leaves.filter((l) => l.tone === 'front').length, 30)
  for (const leaf of leaves) {
    const d = Math.hypot(leaf.x - 240, leaf.y - 180)
    assert.ok(d >= 82 - 11 && d <= 82 + 11)
  }
  const small = generateWreathLeaves(75, 55, 25, 0.4)
  assert.ok(small[0].rx < leaves[0].rx)
})

test('generateArchSnow stays inside the arch and starts mid-fall', () => {
  const snow = generateArchSnow(16)
  assert.equal(snow.length, 16)
  assert.deepEqual(snow, generateArchSnow(16))
  assert.equal(generateArchSnow(100).length, 40)
  for (const flake of snow) {
    assert.ok(flake.x >= 70 && flake.x <= 410)
    assert.ok(flake.r > 0 && flake.r <= 3.5)
    assert.ok(flake.delaySec <= 0)
    assert.ok(flake.durationSec >= 9)
  }
})
