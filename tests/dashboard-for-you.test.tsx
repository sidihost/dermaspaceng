import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import * as react from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as jsx from 'react/jsx-runtime'
import { load } from './helpers/route-module'
import * as preferences from '../lib/customer-preferences'
import * as recommendations from '../lib/recommend-treatments'
import { SERVICES_CATALOG } from '../lib/services-catalog'
import * as photos from '../components/recommendations/treatment-photo'

const answers = { ...preferences.EMPTY_PREFERENCES, skinType: 'Combination', concerns: ['Acne'], preferredServices: ['Massages'] }
const link = { default: (props: any) => createElement('a', props) }

const showcase = load('components/recommendations/treatment-showcase.tsx', {
  react,
  'react/jsx-runtime': jsx,
  'next/image': { default: ({ fill, quality, sizes, ...props }: any) => createElement('img', props) },
  'next/link': link,
  'lucide-react': { ArrowRight: () => null },
  '@/components/shared/brand-butterfly': { BrandButterfly: () => null },
})

function render(catalog = SERVICES_CATALOG) {
  const { PicksForYou } = load('components/recommendations/picks-for-you.tsx', {
    'react/jsx-runtime': jsx,
    'next/link': link,
    '@/components/previews/use-live-treatments': { useLiveTreatments: () => ({ catalog }) },
    '@/lib/customer-preferences': preferences,
    '@/lib/recommend-treatments': recommendations,
    '@/lib/services-catalog': { SERVICES_CATALOG },
    './treatment-showcase': showcase,
    './treatment-photo': photos,
  })
  return renderToStaticMarkup(createElement(PicksForYou, { preferences: answers }))
}

test('homepage and services picks show matched treatments, why, and the way to change the answers', () => {
  const html = render()
  assert.match(html, /Chosen for acne, combination skin and massages\./)
  for (const pick of recommendations.recommendTreatments(SERVICES_CATALOG, answers)) {
    assert.ok(html.includes(pick.name.replaceAll('&', '&amp;')))
    assert.ok(html.includes(pick.reason))
  }
  assert.match(html, /href="\/dashboard\/preferences"[^>]*>Change my answers</)
})

test('picks use the live price, and show nothing without a match', () => {
  const catalog = structuredClone(SERVICES_CATALOG)
  for (const category of catalog) for (const treatment of category.treatments) treatment.priceFrom = 123456
  assert.match(render(catalog), /₦123,456/)
  assert.equal(render([]), '')
})

test('treatment showcase is white, with dark text and white cards', () => {
  const html = render()
  assert.match(html, /<section [^>]*class="[^"]*\bbg-white\b[^"]*\btext-gray-900\b/)
  assert.match(html, /text-derma-700[^>]*>\s*Change my answers/)
  assert.match(html, /bottom-2 [^"]*\bbg-white\b[^"]*\btext-gray-900\b/)
  assert.doesNotMatch(html, /bottom-2 [^"]*\bbg-derma-900\b/)
})

test('treatment showcase heading uses the site font, like the other sections', () => {
  const html = render()
  assert.match(html, /<h2 id="picks-for-you" class="text-2xl font-bold text-gray-900 md:text-3xl">Recommended <span class="text-derma-600">for you<\/span>/)
  assert.doesNotMatch(html, /font-serif/)
})

test('dashboard keeps the original compact white welcome and even corners', () => {
  const page = readFileSync('app/dashboard/page.tsx', 'utf8')
  assert.match(page, /bg-white rounded-2xl border border-gray-100 p-2.5 md:p-3 lg:p-6/)
  assert.match(page, /w-10 h-10 md:w-11 md:h-11 lg:w-14 lg:h-14 rounded-xl lg:rounded-2xl/)
  for (const name of ['app/dashboard/page.tsx',
    'components/dashboard/activity-feed.tsx', 'components/dashboard/security-reminder.tsx']) {
    const text = readFileSync(name, 'utf8')
    assert.doesNotMatch(text, /font-serif|rounded-\[[^\]]*_|clip-path|skew-/, name)
  }
})

test('dashboard has no recommendations card, and still asks customers who have not answered', () => {
  const page = readFileSync('app/dashboard/page.tsx', 'utf8')
  assert.doesNotMatch(page, /DashboardPicks|PicksForYou|Recommended for you/)
  assert.ok(page.includes('setSavedAnswers(toCustomerPreferences(data.preferences))'))
  assert.ok(page.includes('savedAnswers && answeredCount(savedAnswers) === 0 && <TellUsCard />'))
})
