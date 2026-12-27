import assert from 'node:assert/strict'
import test from 'node:test'
import { PACKAGE_ZONES, ZONES } from './body-zones'
import { advance, distanceToSegment, growHairs, insidePolygon } from './laser-motion'
import { packageDeals, zoneGroups } from './laser-prices'

test('every priced area lights a shape for women and men', () => {
  const names = zoneGroups.flatMap((group) => group.zones.map((zone) => zone.name))
  assert.equal(names.length, 23)
  assert.deepEqual([...names].sort(), Object.keys(ZONES).sort())
  for (const name of names) {
    assert.match(ZONES[name].area.women, /^M.+Z$/, name)
    assert.match(ZONES[name].area.men, /^M.+Z$/, name)
  }
})

test('every package lights areas that exist', () => {
  assert.deepEqual(packageDeals.map((deal) => deal.name).sort(), Object.keys(PACKAGE_ZONES).sort())
  for (const [name, { zones = [], area, view }] of Object.entries(PACKAGE_ZONES)) {
    assert.ok(zones.length || area, name)
    for (const zone of zones) assert.equal(ZONES[zone]?.view, view, `${name}: ${zone}`)
  }
})

test('the same hairs grow every time, and only on skin', () => {
  const hairs = growHairs()
  assert.deepEqual(hairs, growHairs())
  assert.ok(hairs.length > 800 && hairs.length < 2500, `${hairs.length} hairs`)
  // Her face stays bare.
  assert.equal(hairs.filter((h) => h.x > 400 && h.x < 640 && h.y > 200 && h.y < 740).length, 0)
})

test('the laser clears what it passes over and nothing further away', () => {
  assert.equal(distanceToSegment({ x: 50, y: 10 }, { x: 0, y: 0 }, { x: 100, y: 0 }), 10)
  assert.equal(distanceToSegment({ x: 130, y: 40 }, { x: 0, y: 0 }, { x: 100, y: 0 }), 50)
  assert.equal(distanceToSegment({ x: 3, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 0 }), 5)
  assert.ok(insidePolygon({ x: 5, y: 5 }, [[0, 0], [10, 0], [10, 10], [0, 10]]))
  assert.ok(!insidePolygon({ x: 15, y: 5 }, [[0, 0], [10, 0], [10, 10], [0, 10]]))
})

test('a route is walked at one speed and stops at its end', () => {
  const route = [{ x: 10, y: 0 }, { x: 10, y: 10 }]
  assert.deepEqual(advance({ x: 0, y: 0 }, route, 15), { x: 10, y: 5 })
  assert.equal(route.length, 1)
  assert.deepEqual(advance({ x: 10, y: 5 }, route, 50), { x: 10, y: 10 })
  assert.equal(route.length, 0)
})
