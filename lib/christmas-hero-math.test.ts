import test from 'node:test'
import assert from 'node:assert/strict'
import {
  computeSanctuaryViewport,
  generateFestiveSnowflakes,
  computeLaserPulseRings,
  buildTreeTierPaths,
  sampleGarlandLights,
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

test('buildTreeTierPaths draws a closed tier with an even scalloped hem', () => {
  const tier = buildTreeTierPaths(210, 84, 186, 54, 4)
  assert.ok(tier.full.startsWith('M210 84'))
  assert.ok(tier.full.endsWith('Z'))
  assert.ok(tier.rightHalf.startsWith('M210 84'))
  // 2 flared sides + 4 hem arcs on the full tier, 1 side + 2 arcs on the right half
  assert.equal((tier.full.match(/Q/g) || []).length, 6)
  assert.equal((tier.rightHalf.match(/Q/g) || []).length, 3)
  // right half closes on the centre line of the hem
  assert.ok(/ 210 186 Z$/.test(tier.rightHalf))

  const odd = buildTreeTierPaths(100, 0, 50, 30, 5)
  assert.equal((odd.full.match(/Q/g) || []).length, 2 + 6)
  assert.deepEqual(buildTreeTierPaths(210, 84, 186, 54, 4), tier)
})

test('sampleGarlandLights spaces lights along the garland, never on its ends', () => {
  const lights = sampleGarlandLights({ x: 0, y: 0 }, { x: 50, y: 40 }, { x: 100, y: 0 }, 4)
  assert.equal(lights.length, 4)
  for (let i = 1; i < lights.length; i++) {
    assert.ok(lights[i].x > lights[i - 1].x)
  }
  for (const p of lights) {
    assert.ok(p.x > 0 && p.x < 100)
    assert.ok(p.y > 0 && p.y <= 20)
  }
  // symmetric curve gives mirrored lights
  assert.equal(lights[0].y, lights[3].y)
  assert.equal(sampleGarlandLights({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 2, y: 0 }, 0).length, 0)
})
