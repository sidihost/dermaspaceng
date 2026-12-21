import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CRESCENT_END,
  CRESCENT_OUTER,
  CRESCENT_START,
  HERO_BOTTOM_BAR_PX,
  cappedPixelRatio,
  chooseHeroRenderMode,
  computeSceneLayout,
  createRng,
  crescentThickness,
  easeOutBack,
  easeOutCubic,
  frameIntervalMs,
  generateCrescentLeaves,
  generateSnowCrystals,
  wingOutline,
  wrapFall,
} from './christmas-3d-math'

test('createRng is deterministic and stays in [0, 1)', () => {
  const a = createRng(7)
  const b = createRng(7)
  for (let i = 0; i < 200; i++) {
    const x = a()
    assert.equal(x, b())
    assert.ok(x >= 0 && x < 1)
  }
  assert.notEqual(createRng(7)(), createRng(8)())
})

test('crescentThickness has thin tips and a full body like the logo moon', () => {
  const tip0 = crescentThickness(0)
  const tip1 = crescentThickness(1)
  const body = crescentThickness(0.55)
  assert.ok(tip0 < 0.06 && tip1 < 0.06)
  assert.ok(body > 0.28)
  assert.equal(crescentThickness(-1), crescentThickness(0))
  assert.equal(crescentThickness(2), crescentThickness(1))
})

test('generateCrescentLeaves follows the crescent and is deterministic', () => {
  const leaves = generateCrescentLeaves(30, 3)
  // A pair per step plus a top row on the full part of the moon.
  assert.ok(leaves.length > 60 && leaves.length <= 90)
  assert.deepEqual(leaves, generateCrescentLeaves(30, 3))
  for (const l of leaves) {
    assert.ok(l.t >= 0 && l.t <= 1)
    assert.ok(l.theta >= CRESCENT_START - 1e-9 && l.theta <= CRESCENT_END + 1e-9)
    // Never wider than the crescent at that point.
    assert.ok(Math.abs(l.radial) <= crescentThickness(l.t) + 1e-9)
    assert.ok([0, 1, 2].includes(l.tone))
    assert.ok(l.scale > 0)
  }
  // Leaves facing the viewer are the light tone.
  assert.ok(leaves.filter((l) => l.tone === 2).every((l) => Math.abs(l.tube) <= 0.5))
  assert.equal(generateCrescentLeaves(0).length, 0)
})

test('generateSnowCrystals stays inside its box and nearer crystals are larger', () => {
  const snow = generateSnowCrystals(60, 1, 2, 1.5, 1)
  assert.equal(snow.length, 60)
  for (const s of snow) {
    assert.ok(Math.abs(s.x) <= 2 && Math.abs(s.y) <= 1.5 && Math.abs(s.z) <= 1)
    assert.ok(s.size > 0 && s.fall > 0)
  }
  const near = snow.filter((s) => s.z > 0.5)
  const far = snow.filter((s) => s.z < -0.5)
  const avg = (xs: typeof snow) => xs.reduce((n, s) => n + s.size, 0) / xs.length
  assert.ok(avg(near) > avg(far))
})

test('wrapFall keeps falling snow inside [-span, span)', () => {
  assert.equal(wrapFall(0, 2), 0)
  assert.ok(Math.abs(wrapFall(-2.5, 2) - 1.5) < 1e-9)
  for (const y of [-100, -4.1, 3.99, 57]) {
    const v = wrapFall(y, 2)
    assert.ok(v >= -2 && v < 2)
  }
})

test('computeSceneLayout keeps the piece clear of the copy on phones and desktop', () => {
  // Phone 390 x 500 hero: lower right, beside the buttons, fully above the bottom bar.
  const phone = computeSceneLayout(390, 500)
  assert.equal(phone.compact, true)
  assert.ok(phone.cx > 390 * 0.7)
  assert.ok(phone.radius >= 64, 'large on phones')
  // Clear of the Book Appointment button (ends 224px from the left at 390px).
  assert.ok(phone.cx - phone.radius * CRESCENT_OUTER > 224)
  assert.ok(phone.cy + phone.radius * CRESCENT_OUTER <= 500 - HERO_BOTTOM_BAR_PX)
  // Below the description (it ends 244px into the hero at 390px wide).
  assert.ok(phone.cy - phone.radius * CRESCENT_OUTER >= 230)
  assert.ok(phone.cy - phone.radius * phone.snowSpanY >= 230, 'snow stays below the description')
  // Flat orbits on phones keep the floating objects out of the copy.
  assert.ok(phone.orbitY < phone.orbitX)
  // Small Android.
  const small = computeSceneLayout(360, 500)
  assert.ok(small.cx + small.radius <= 360 + small.radius * 0.3)
  // Desktop 1440 x 560: right half, clear of the 640px headline.
  const desk = computeSceneLayout(1440, 560)
  assert.equal(desk.compact, false)
  assert.ok(desk.cx - desk.radius * CRESCENT_OUTER > 760)
  assert.ok(desk.cx + desk.radius * CRESCENT_OUTER < 1440 - 40)
  assert.ok(desk.orbitX >= desk.orbitY)
  // Orbits stay left of the slide meter (right-6, about 60px wide).
  assert.ok(desk.cx + desk.radius * 2.1 * desk.orbitX < 1440 - 60)
  assert.ok(desk.snow > phone.snow && desk.leaves > phone.leaves)
  // Tablet.
  const tab = computeSceneLayout(768, 520)
  assert.ok(tab.cx - tab.radius * CRESCENT_OUTER > 480)
})

test('chooseHeroRenderMode falls back to the SVG when it should', () => {
  const good = { webgl: true, reducedMotion: false, deviceMemory: 4, hardwareConcurrency: 8 }
  assert.equal(chooseHeroRenderMode(good), '3d')
  assert.equal(chooseHeroRenderMode({ ...good, webgl: false }), 'svg')
  assert.equal(chooseHeroRenderMode({ ...good, reducedMotion: true }), 'svg')
  assert.equal(chooseHeroRenderMode({ ...good, deviceMemory: 2 }), 'svg')
  assert.equal(chooseHeroRenderMode({ ...good, hardwareConcurrency: 2 }), 'svg')
  // Safari and Firefox hide deviceMemory: unknown is not low-end.
  assert.equal(chooseHeroRenderMode({ webgl: true, reducedMotion: false }), '3d')
})

test('pixel ratio and frame rate caps', () => {
  assert.equal(cappedPixelRatio(3, true), 1.25)
  assert.equal(cappedPixelRatio(3, false), 1.5)
  assert.equal(cappedPixelRatio(1, false), 1)
  assert.equal(cappedPixelRatio(Number.NaN, false), 1)
  assert.ok(frameIntervalMs(true) > 25 && frameIntervalMs(true) < 34)
  assert.equal(frameIntervalMs(false), 0)
})

test('easing ends where it should', () => {
  assert.equal(easeOutCubic(0), 0)
  assert.equal(easeOutCubic(1), 1)
  assert.ok(Math.abs(easeOutBack(0)) < 1e-9)
  assert.ok(Math.abs(easeOutBack(1) - 1) < 1e-9)
  assert.ok(easeOutBack(0.8) > 1, 'overshoots before settling')
})

test('wingOutline is a closed lens from the root to a pointed tip', () => {
  const pts = wingOutline(Math.PI / 2, 1, 0.3, 0.2, 6)
  assert.equal(pts.length, 13)
  const tip = pts[6]
  assert.ok(Math.abs(tip[0]) < 1e-9 && Math.abs(tip[1] - 1) < 1e-9)
  // Outer side bulges one way, inner side the other.
  assert.ok(pts[2][0] < 0 && pts[10][0] > 0)
  assert.ok(Math.max(...pts.map((p) => Math.abs(p[0]))) <= 0.3 + 1e-9)
})
