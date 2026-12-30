import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec'
import { BRAND_BUTTERFLY_PATHS } from '../components/shared/brand-butterfly'
import { BRANCH_COORDINATES } from '../lib/branch-coordinates'
import { getCameraOffset, getLauncherBottom, getPanelInsets, getRoutePadding, isInComfortableView } from '../lib/map-camera'
import { VECTOR_MAP_ATTRIBUTION, getBranchMapStyle } from '../lib/map-style'

const map = { top: 100, left: 0, width: 390, height: 560 }

test('the branded map style is valid and needs no key', () => {
  const style = getBranchMapStyle()
  assert.deepEqual(validateStyleMin(style).map((e) => e.message), [])
  assert.doesNotMatch(JSON.stringify(style), /[?&](api_)?key=/)
  assert.match(VECTOR_MAP_ATTRIBUTION, /openstreetmap\.org\/copyright/)
  const ids = style.layers.map((l) => l.id)
  assert.equal(new Set(ids).size, ids.length)
})

test('a full-width panel is treated as a bottom sheet and lifts the pin above it', () => {
  const insets = getPanelInsets(map, { top: 460, left: 0, width: 390, height: 200 })
  assert.deepEqual(insets, { top: 0, right: 0, bottom: 200, left: 0 })
  assert.deepEqual(getCameraOffset(insets), [0, 100])
})

test('a narrow panel is treated as docked left and moves the pin right of it', () => {
  const insets = getPanelInsets(
    { ...map, width: 1366 },
    { top: 116, left: 16, width: 368, height: 400 },
  )
  assert.deepEqual(insets, { top: 0, right: 0, bottom: 0, left: 384 })
  assert.deepEqual(getCameraOffset(insets), [-192, 0])
})

test('route padding always leaves map to draw the route in', () => {
  for (const size of [{ x: 326, y: 256 }, { x: 390, y: 560 }, { x: 1366, y: 668 }]) {
    const { paddingTopLeft: [l, t], paddingBottomRight: [r, b] } = getRoutePadding(
      { top: 48, right: 0, bottom: 480, left: 0 },
      size,
    )
    assert.ok(l + r < size.x && t + b < size.y, JSON.stringify(size))
  }
})

test('following re-centres only when the dot nears an edge or slips behind the panel', () => {
  const insets = { top: 0, right: 0, bottom: 200, left: 0 }
  const size = { x: 390, y: 560 }
  assert.equal(isInComfortableView({ x: 195, y: 180 }, insets, size), true)
  assert.equal(isInComfortableView({ x: 195, y: 400 }, insets, size), false)
  assert.equal(isInComfortableView({ x: 5, y: 180 }, insets, size), false)
})

test('pins sit on the streets in the branch addresses and match the published position', () => {
  const layout = readFileSync('app/layout.tsx', 'utf8')
  assert.ok(layout.includes(`"latitude": ${BRANCH_COORDINATES.vi.lat}`))
  assert.ok(layout.includes(`"longitude": ${BRANCH_COORDINATES.vi.lng}`))
  // Agbeke Rotinwa Close, from OpenStreetMap.
  const { lat, lng } = BRANCH_COORDINATES.ikoyi
  assert.ok(lat > 6.4556 && lat < 6.4565 && lng > 3.4163 && lng < 3.4192)
})

test('the map keeps every control and follows the no-shadow, no-gradient, no-sparkle rules', () => {
  const src = readFileSync('components/home/interactive-map.tsx', 'utf8')
  for (const label of ['Zoom in', 'Zoom out', 'Exit directions', 'Show my location', 'Open in Google Maps', 'Travel mode']) {
    assert.ok(src.includes(label), label)
  }
  assert.doesNotMatch(src, /gradient|Sparkle|\bZap\b|\bshadow-|drop-shadow|box-shadow:(?! none)/)
})

test('pins carry the butterfly from the company logo', () => {
  const src = readFileSync('components/home/interactive-map.tsx', 'utf8')
  const pin = src.slice(src.indexOf('class="ds-marker-pin"'), src.indexOf('class="ds-marker-label"'))
  assert.match(pin, /BRAND_BUTTERFLY_PATHS\.map/)
  assert.equal(BRAND_BUTTERFLY_PATHS.length, 2)
  for (const d of BRAND_BUTTERFLY_PATHS) {
    assert.match(d, /^M[\d .]+(C[\d .]+)+Z$/)
    for (const n of d.match(/[\d.]+/g)!) assert.ok(Number(n) >= 0 && Number(n) <= 104, n)
  }
})

test('the chat button clears the phone panel and stays below the map controls', () => {
  const none = { top: 0, right: 0, bottom: 0, left: 0 }
  assert.equal(getLauncherBottom({ ...none, left: 356 }, 700), null)
  assert.equal(getLauncherBottom({ ...none, bottom: 250 }, 780), 266)
  assert.equal(getLauncherBottom({ ...none, bottom: 560 }, 600), 380)
})
