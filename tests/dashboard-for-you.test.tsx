import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as jsx from 'react/jsx-runtime'
import { load } from './helpers/route-module'
import * as preferences from '../lib/customer-preferences'
import * as recommendations from '../lib/recommend-treatments'
import { SERVICES_CATALOG } from '../lib/services-catalog'
import { treatmentPhoto } from '../components/recommendations/treatment-photo'

const answers = { ...preferences.EMPTY_PREFERENCES, skinType: 'Combination', concerns: ['Acne'], preferredServices: ['Massages'] }

function render(patch: Partial<typeof answers> = {}, catalog = SERVICES_CATALOG, photo = treatmentPhoto) {
  const { DashboardPicks } = load('components/dashboard/for-you.tsx', {
    'react/jsx-runtime': jsx,
    'next/image': { default: ({ fill, quality, sizes, ...props }: any) => createElement('img', props) },
    'next/link': { default: (props: any) => createElement('a', props) },
    'lucide-react': { ArrowRight: () => null },
    '@/components/previews/use-live-treatments': { useLiveTreatments: () => ({ catalog }) },
    '@/components/recommendations/picks-for-you': {
      canPickFor: (p: any) => Boolean(p.skinType || p.concerns?.length || p.preferredServices?.length),
    },
    '@/components/recommendations/treatment-photo': { treatmentPhoto: photo },
    '@/lib/customer-preferences': preferences,
    '@/lib/recommend-treatments': recommendations,
    '@/lib/services-catalog': { SERVICES_CATALOG },
  })
  return renderToStaticMarkup(createElement(DashboardPicks, { preferences: { ...answers, ...patch } }))
}
const images = (html: string) => [...html.matchAll(/<img [^>]*src="([^"]+)"/g)].map((m) => m[1])

test('dashboard picks show matched treatments, why, and the way to change the answers', () => {
  const html = render()
  assert.match(html, /Chosen for acne, combination skin and massages\./)
  for (const pick of recommendations.recommendTreatments(SERVICES_CATALOG, answers, 3)) {
    assert.ok(html.includes(pick.name.replaceAll('&', '&amp;')))
    assert.ok(html.includes(pick.reason))
  }
  assert.match(html, /href="\/dashboard\/preferences"[^>]*>Change my answers</)
})

test('dashboard picks use the same wording as the homepage recommendations', () => {
  const homepage = readFileSync('components/recommendations/picks-for-you.tsx', 'utf8')
  const html = render()
  for (const words of ['Recommended for you', 'Chosen for ', 'Change my answers', 'Your best match', 'Not sure? Book a consultation', 'More treatments recommended for you']) {
    assert.ok(homepage.includes(words), `homepage: ${words}`)
    assert.ok(html.includes(words), `dashboard: ${words}`)
  }
})

test('no photo appears twice, even when treatments share one', () => {
  const different = render({}, SERVICES_CATALOG, (id) => ({ image: `/${id}.jpg`, position: '50% 50%' }))
  assert.equal(images(different).length, 3)
  assert.equal(new Set(images(different)).size, 3)

  const shared = render({}, SERVICES_CATALOG, () => ({ image: '/same.jpg', position: '50% 50%' }))
  assert.deepEqual(images(shared), ['/same.jpg'])
})

test('dashboard picks use the live price', () => {
  const catalog = structuredClone(SERVICES_CATALOG)
  for (const category of catalog) for (const treatment of category.treatments) treatment.priceFrom = 123456
  assert.match(render({}, catalog), /₦123,456/)
})

test('nothing shows without answers to pick from, or without a match', () => {
  assert.equal(render({ skinType: '', concerns: [], preferredServices: [], preferredLocation: 'Ikoyi' }), '')
  assert.equal(render({}, []), '')
})


test('dashboard presentation keeps the original compact white welcome and even corners', () => {
  const page = readFileSync('app/dashboard/page.tsx', 'utf8')
  assert.match(page, /bg-white rounded-2xl border border-gray-100 p-2.5 md:p-3 lg:p-6/)
  assert.match(page, /w-10 h-10 md:w-11 md:h-11 lg:w-14 lg:h-14 rounded-xl lg:rounded-2xl/)
  for (const name of ['app/dashboard/page.tsx', 'components/dashboard/for-you.tsx',
    'components/dashboard/activity-feed.tsx', 'components/dashboard/security-reminder.tsx']) {
    const text = readFileSync(name, 'utf8')
    assert.doesNotMatch(text, /font-serif|rounded-\[[^\]]*_|clip-path|skew-/, name)
  }
  const html = render()
  assert.match(html, /id="dashboard-picks-title" class="text-sm font-semibold text-gray-900"/)
  assert.match(html, /rounded-2xl border border-gray-100 bg-white p-3 lg:p-4/)
})

test('restoring the original look preserves saved preferences and their recommendations', () => {
  const page = readFileSync('app/dashboard/page.tsx', 'utf8')
  assert.ok(page.includes('setSavedAnswers(toCustomerPreferences(data.preferences))'))
  assert.ok(page.includes('savedAnswers && answeredCount(savedAnswers) === 0 && <TellUsCard />'))
  assert.ok(page.includes('<DashboardPicks preferences={savedAnswers} />'))
})
