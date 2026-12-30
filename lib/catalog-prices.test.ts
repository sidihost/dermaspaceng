import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { SERVICES_CATALOG } from './services-catalog'
import { durationMinutes, mergeCatalog, type DbTreatmentRow } from './services-catalog-merge'
import { findTreatment, laserDisplayPrice, packageDisplayPrice } from './catalog-display-prices'
import { buildPriceSeedSql, main } from '../scripts/seed-service-prices'
import { treatmentPhoto } from '../components/recommendations/treatment-photo'
import { CONCERNS, SKIN_TYPES, TREATMENTS } from './customer-preferences'
import { recommendTreatments } from './recommend-treatments'
import { getLaserPrices } from '../components/laser/laser-prices'
import { livePackageFacts, buildCanonicalWebsiteFactsPrompt } from './derma-knowledge'

const seedRows: DbTreatmentRow[] = SERVICES_CATALOG.flatMap((c) => c.treatments.map((t, index) => ({
  id: t.id, category_slug: c.slug, slug: t.id, name: t.name,
  duration_minutes: durationMinutes(t.duration), price_naira: t.priceFrom,
  description: t.description, popular: Boolean(t.popular), concerns: t.concerns ?? [],
  is_active: true, display_order: index, override_for_slug: t.id,
  available_locations: t.availableLocations ?? null,
})))
const serialized = (value: unknown) => JSON.parse(JSON.stringify(value))

test('all 114 seeded treatments preserve the entire merged catalog, including variants and hour durations', () => {
  assert.equal(seedRows.length, 114)
  assert.deepEqual(serialized(mergeCatalog([], seedRows)), serialized(SERVICES_CATALOG))
  assert.equal(durationMinutes('3 hours 30 mins'), 210)
  assert.equal(durationMinutes('2 hours'), 120)
  assert.throws(() => durationMinutes('consult us'), /Unsupported/)
})

test('admin price edits reach every package and laser display, removals remain removed', () => {
  for (const category of ['experience-packages', 'laser-hair-removal', 'laser-package-deals']) {
    const row = seedRows.find((r) => r.category_slug === category)!
    const merged = mergeCatalog([], [{ ...row, price_naira: 123456 }])
    const treatment = findTreatment(merged, category, row.slug)!
    assert.equal(packageDisplayPrice(treatment).price, 123456)
    assert.match(laserDisplayPrice(treatment).female, /123,456/)
    assert.equal(findTreatment(mergeCatalog([], [{ ...row, is_active: false }]), category, row.slug), undefined)
  }
})

test('laser gender and half/full face prices come from the shared description, without inventing supplements', () => {
  for (const category of SERVICES_CATALOG.filter((c) => ['laser-hair-removal', 'laser-package-deals'].includes(c.slug))) {
    for (const treatment of category.treatments) {
      assert.notEqual(laserDisplayPrice(treatment).male, 'Ask our team', treatment.id)
    }
  }
  const face = findTreatment(SERVICES_CATALOG, 'laser-hair-removal', 'laser-half-face')!
  assert.deepEqual(laserDisplayPrice(face), { female: '₦60,000 / ₦80,000', male: '₦70,000 / ₦90,000', duration: '30 mins' })
  assert.equal(laserDisplayPrice({ ...face, description: 'Consult our therapists.' }).male, 'Ask our team')
  assert.equal(laserDisplayPrice({ ...face, description: 'Male from ₦75,000 / ₦95,000.' }).male, '₦75,000 / ₦95,000')
})

test('every six-pick list gets distinct existing photos, including all-laser picks', () => {
  for (const category of SERVICES_CATALOG) {
    const used = new Set<string>()
    for (const treatment of category.treatments.slice(0, 6)) {
      const photo = treatmentPhoto(treatment.id, used)
      assert.ok(existsSync(`public${photo.image}`), photo.image)
    }
    assert.equal(used.size, Math.min(6, category.treatments.length))
  }
  assert.deepEqual(treatmentPhoto('laser-full-leg'), treatmentPhoto('laser-full-leg'))
})

test('laser picks show the body area they name', () => {
  const shows = (id: string) => treatmentPhoto(id).image.split('/').pop()
  assert.equal(shows('laser-full-arm'), 'full-arm.webp')
  assert.equal(shows('laser-half-arm'), 'full-arm.webp')
  assert.equal(shows('laser-underarm'), 'underarm.webp')
  assert.equal(shows('laser-brazilian'), 'bikini-line.webp')
  assert.equal(shows('laser-chin-cheeks'), 'chin.webp')
  assert.equal(shows('laser-neck'), 'neck.webp')
  assert.equal(shows('laser-upper-lip'), 'upper-lip.webp')
  assert.equal(shows('laser-full-leg'), 'leg.webp')
  assert.equal(shows('laser-full-back'), 'laser-back.jpg')
  // No photo of its own: show the device, never a different body area.
  assert.equal(shows('laser-chest'), 'handpiece-towels.webp')

  const used = new Set<string>()
  const six = recommendTreatments(SERVICES_CATALOG, { skinType: '', concerns: [], preferredServices: ['Laser'], preferredLocation: '' })
    .map((pick) => [pick.id, treatmentPhoto(pick.id, used).image.split('/').pop()])
  assert.deepEqual(Object.fromEntries(six), {
    'laser-full-arm': 'full-arm.webp', 'laser-underarm': 'underarm.webp', 'laser-brazilian': 'bikini-line.webp',
    'laser-chin-cheeks': 'chin.webp', 'laser-neck': 'neck.webp', 'laser-upper-lip': 'upper-lip.webp',
  })
})

test('all 24,575 nonempty preference combinations produce no repeated recommendation photo', () => {
  const subsets = (values: readonly { value: string }[]) => Array.from({ length: 1 << values.length }, (_, bits) =>
    values.filter((_, i) => bits & (1 << i)).map((item) => item.value))
  let checked = 0
  for (const skinType of ['', ...SKIN_TYPES.map((s) => s.value)]) {
    for (const concerns of subsets(CONCERNS)) {
      for (const preferredServices of subsets(TREATMENTS)) {
        if (!skinType && !concerns.length && !preferredServices.length) continue
        const picks = recommendTreatments(SERVICES_CATALOG, { skinType, concerns, preferredServices, preferredLocation: '' })
        const used = new Set<string>()
        for (const pick of picks) treatmentPhoto(pick.id, used)
        assert.equal(used.size, picks.length)
        checked++
      }
    }
  }
  assert.equal(checked, 24575)
})

test('live laser body map, cards, peel tiles, and assistant package facts use admin prices', () => {
  const rows = seedRows.map((r) => ({ ...r, price_naira: 123456 }))
  const catalog = mergeCatalog([], rows)
  const laser = getLaserPrices(catalog)
  assert.equal(laser.zoneGroups.flatMap((g) => g.zones).find((z) => z.name === 'Under Arm')?.women, '123,456')
  assert.equal(laser.packageDeals[0].women, '123,456')
  assert.equal(laser.peelPrices[0].price, '123,456')
  assert.ok(livePackageFacts(catalog).every((p) => p.priceNaira === 123456))
  assert.match(buildCanonicalWebsiteFactsPrompt(catalog), /₦123,456/)
  assert.equal(getLaserPrices([]).zoneGroups.length, 0)
  assert.equal(getLaserPrices([]).packageDeals.length, 0)
  const raised = findTreatment(catalog, 'experience-packages', 'bronze-experience-single')!
  assert.equal(packageDisplayPrice(raised).originalPrice, undefined)
})

test('seed preview has safety gates and never overwrites an existing admin row', () => {
  const sql = buildPriceSeedSql()
  assert.match(sql, /BEGIN;/)
  assert.match(sql, /ON CONFLICT \(category_slug, slug\) DO NOTHING/)
  assert.match(sql, /COMMIT;/)
  assert.throws(() => main(['--apply']), /Get approval first/)
  assert.throws(() => main(['--typo']), /Unknown argument/)
})

test('package and laser surfaces do not keep their own treatment price literals', () => {
  for (const file of ['app/packages/page.tsx', 'components/home/packages-section.tsx', 'app/services/laser-hair-removal/page.tsx', 'app/services/laser-package-deals/page.tsx']) {
    const text = readFileSync(file, 'utf8')
    assert.doesNotMatch(text, /(?:price|originalPrice):\s*\d|(?:female|male):\s*'₦/)
    assert.match(text, /findTreatment/)
  }
})
