import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync, readdirSync } from 'node:fs'
import { isPricedLaser, lastLaserVisit, laserSuggestion } from './personalization'
import { fromPrice, packageDeals, peelPrices, zoneGroups } from './laser-prices'
import type { Booking, BookingService } from '@/hooks/use-user-personalization'

const service = (name = 'Under Arm', category = 'Laser Hair Removal'): BookingService => ({
  treatmentId: 'priced', treatmentName: name, categoryId: 'laser', categoryName: category, price: 5000000, duration: 30,
})
const visit = (id: string, date: string, status = 'completed', services = [service()]): Booking => ({
  id, appointmentDate: date, status, services, bookingReference: id, locationName: 'Preview studio', appointmentTime: '11:00', totalPrice: 5000000,
})
test('rebook only matches priced areas in the correct category', () => {
  assert.ok(isPricedLaser(service()))
  assert.ok(isPricedLaser(service('Underarm + Hollywood')))
  assert.ok(isPricedLaser(service('Full Face', 'Hollywood Carbon Peel')))
  assert.ok(isPricedLaser(service('Carbon Peel Half Face', 'Carbon Peel')))
  assert.equal(isPricedLaser(service('Full Face', 'Facials')), false)
  for (const name of ['Q-Switch', 'IPL', 'Erbium', 'CO2']) assert.equal(isPricedLaser(service(name)), false)
  assert.equal(isPricedLaser(service('Half Leg', 'Carbon Peel')), false)
})
test('last visit is the newest completed past laser visit, not booking array order', () => {
  const list = [visit('old', '2026-01-01'), visit('cancelled', '2026-12-01', 'cancelled'), visit('new', '2026-11-01'), visit('future', '2027-01-01'), visit('other', '2026-12-02', 'completed', [service('Facial', 'Facials')]), visit('bad', 'bad')]
  assert.equal(lastLaserVisit(list, Date.parse('2026-12-27'))?.id, 'new')
  assert.equal(list[0].id, 'old', 'does not mutate SWR history')
  assert.equal(lastLaserVisit([]), undefined)
})
test('concerns suggest only the priced hair or carbon sections without prescribing', () => {
  assert.equal(laserSuggestion(['Ingrown hair']).href, '#pricing')
  assert.equal(laserSuggestion(['Acne']).href, '#carbon-peel')
  assert.equal(laserSuggestion(['Hyperpigmentation']).href, '#carbon-peel')
  assert.equal(laserSuggestion(['Fine lines']).href, '#pricing')
  assert.equal(laserSuggestion([]).href, '#pricing')
})
test('every "From" price is the lowest price of its part of the page', () => {
  const lowest = (prices: string[]) => Math.min(...prices.map((p) => Number(p.replace(/,/g, ''))))
  const shown = (price: string) => Number(price.replace(/,/g, ''))
  assert.equal(shown(fromPrice.hair), lowest(zoneGroups.flatMap((g) => g.zones.flatMap((z) => [z.women, z.men]))))
  assert.equal(shown(fromPrice.peel), lowest(peelPrices.map((p) => p.price)))
  assert.equal(shown(fromPrice.packages), lowest(packageDeals.flatMap((d) => [d.women, d.men])))
  assert.equal(laserSuggestion(['Acne']).from, fromPrice.peel)
  assert.equal(laserSuggestion(['Ingrown hair']).from, fromPrice.hair)
})
test('laser cards keep the design rules: no shadows, gradients, sparkle or zap icons', () => {
  const sources = readdirSync('components/laser').filter((f) => /\.(tsx|css)$/.test(f)).map((f) => readFileSync(`components/laser/${f}`, 'utf8')).join('\n')
  assert.doesNotMatch(sources, /box-shadow|drop-shadow|\bshadow-|gradient|Sparkle|\bZap\b/)
})
test('smoke and autoplay are gone, replay remains accessible, services cards are not reused', () => {
  const sources = readdirSync('components/laser').filter((f) => /\.(tsx|css)$/.test(f) && !f.includes('.test.')).map((f) => readFileSync(`components/laser/${f}`, 'utf8')).join('\n')
  assert.doesNotMatch(sources, /smoke|Do it for me|StageBar|SMOKE_PUFF/)
  const stage = readFileSync('components/laser/laser-stage.tsx', 'utf8')
  assert.match(stage, /onClick=\{onReplay\}/)
  assert.match(stage, /Hold and slide/)
  const page = readFileSync('components/laser/laser-page-content.tsx', 'utf8')
  assert.doesNotMatch(page, /RecommendedForYou|QuickRebook|SkinCareTips/)
  assert.match(readFileSync('components/laser/body-prices.tsx', 'utf8'), /Real skin takes a few sessions/)
})
