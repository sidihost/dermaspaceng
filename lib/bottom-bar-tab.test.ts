import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { activeBottomBarTab } from './bottom-bar-tab'

test('each page lights the tab it belongs to', () => {
  const cases: [string, string | null][] = [
    ['/', 'home'],
    ['/services', 'services'],
    ['/services/waxing', 'services'],
    ['/packages', 'services'],
    ['/laser-tech', 'services'],
    ['/survey', 'services'],
    ['/consultation', 'services'],
    ['/free-consultation', 'services'],
    ['/booking', 'book'],
    ['/booking/confirmation', 'book'],
    ['/dashboard', 'account'],
    ['/dashboard/settings', 'account'],
    ['/about', null],
    ['', null],
  ]
  for (const [pathname, tab] of cases) {
    assert.equal(activeBottomBarTab(pathname), tab, pathname)
  }
})

test('a page that only starts like a tab does not light it', () => {
  assert.equal(activeBottomBarTab('/bookings-by-ada'), null)
  assert.equal(activeBottomBarTab('/servicesfan'), null)
})

test('an open sheet is the only selected tab', () => {
  assert.equal(activeBottomBarTab('/', 'services'), 'services')
  assert.equal(activeBottomBarTab('/booking', 'account'), 'account')
  assert.equal(activeBottomBarTab('/', 'search'), 'search')
})

test('the bar stays flat: no gradient or shadow', () => {
  const source = readFileSync('components/layout/mobile-nav.tsx', 'utf8')
  const bar = source.slice(source.indexOf('{/* Bottom Navigation'))
  assert.ok(bar.length > 500)
  assert.doesNotMatch(bar, /(?:conic|linear|radial)-gradient\(|bg-gradient|shadow-/)
})
