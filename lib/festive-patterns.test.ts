import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildCrystalLattice,
  buildDotRing,
  buildDotsPath,
  buildEvergreenPath,
  buildFishScale,
  buildForest,
  buildHillPath,
  buildScallopValance,
  buildStreamer,
  hillY,
  scallopJoins,
} from './festive-patterns'

test('crystal lattice is deterministic and stays inside its box', () => {
  const a = buildCrystalLattice(400, 300, 56, 4.5)
  const b = buildCrystalLattice(400, 300, 56, 4.5)
  assert.deepEqual(a, b)
  assert.ok(a.crystals.length > 0)
  assert.ok(a.dots.length > 0)
  for (const d of a.dots) {
    assert.ok(d.x >= 0 && d.x <= 400)
    assert.ok(d.y >= 0 && d.y <= 300)
  }
})

test('scallop valance covers the full width with one join per scallop edge', () => {
  const d = buildScallopValance(100, 4, 10)
  assert.ok(d.startsWith('M0 0V4'))
  assert.ok(d.endsWith('V0Z'))
  assert.equal((d.match(/A/g) ?? []).length, 5)
  const joins = scallopJoins(100, 4, 10)
  assert.equal(joins.length, 6)
  assert.equal(joins[5].x, 100)
})

test('forest trees stand exactly on the hill ridge', () => {
  const hill = { base: 40, amplitude: 6, wavelength: 300, phase: 1 }
  const trees = buildForest(600, hill, 50, 20)
  assert.ok(trees.length >= 10)
  for (const t of trees) {
    assert.equal(t.baseY, hillY(t.x, hill))
    assert.ok(t.height >= 20 && t.height <= 40)
    assert.ok(buildEvergreenPath(t).includes('Z'))
  }
  const path = buildHillPath(600, 80, hill)
  assert.ok(path.startsWith('M0 80'))
  assert.ok(path.endsWith('Z'))
})

test('pearl-ring firework spaces its pearls evenly on the circle', () => {
  const ring = buildDotRing(50, 50, 20, 8)
  assert.equal(ring.length, 8)
  for (const p of ring) {
    const r = Math.hypot(p.x - 50, p.y - 50)
    assert.ok(Math.abs(r - 20) < 0.05)
  }
  assert.equal((buildDotsPath(ring, 2).match(/M/g) ?? []).length, 8)
})

test('fish-scale lattice and streamers produce drawable paths', () => {
  const scales = buildFishScale(200, 100, 20)
  assert.ok(scales.startsWith('M'))
  assert.ok((scales.match(/A/g) ?? []).length > 10)
  const s = buildStreamer(10, 0, 60, 5, 3)
  assert.equal((s.match(/Q/g) ?? []).length, 6)
})
