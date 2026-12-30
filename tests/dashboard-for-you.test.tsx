import test from 'node:test'
import assert from 'node:assert/strict'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import * as jsx from 'react/jsx-runtime'
import { load } from './helpers/route-module'
import * as preferences from '../lib/customer-preferences'
import * as recommendations from '../lib/recommend-treatments'
import { SERVICES_CATALOG } from '../lib/services-catalog'

function component(auth = { isLoading: false, isAuthenticated: true, preferences: null as unknown }) {
  return load('components/dashboard/for-you.tsx', {
    'react/jsx-runtime': jsx,
    'next/image': { default: ({ fill, sizes, ...props }: any) => createElement('img', props) },
    'next/link': { default: (props: any) => createElement('a', props) },
    'lucide-react': { ArrowRight: () => null, Sliders: () => null },
    '@/hooks/use-auth': { useAuth: () => auth },
    '@/components/previews/use-live-treatments': { useLiveTreatments: () => ({ catalog: SERVICES_CATALOG }) },
    '@/components/recommendations/tell-us-card': { TellUsCard: () => createElement('a', { href: '/dashboard/preferences' }, 'Tell us about your skin') },
    '@/components/recommendations/treatment-photo': { treatmentPhoto: () => ({ image: '/test-treatment.jpg', position: '50% 50%' }) },
    '@/lib/customer-preferences': preferences,
    '@/lib/recommend-treatments': recommendations,
    '@/lib/services-catalog': { SERVICES_CATALOG },
  })
}

const answers = { ...preferences.EMPTY_PREFERENCES, skinType: 'Combination', concerns: ['Acne'], preferredServices: ['Massages'] }
const render = (patch = {}, catalog = SERVICES_CATALOG) =>
  renderToStaticMarkup(createElement(component().DashboardPicks, { preferences: { ...answers, ...patch }, catalog }))

test('dashboard picks show real matched treatments and their saved-answer reasons', () => {
  const html = render()
  assert.match(html, /Picked for your next visit/)
  assert.match(html, /acne, combination skin and massages/)
  for (const pick of recommendations.recommendTreatments(SERVICES_CATALOG, answers, 3)) {
    assert.ok(html.includes(pick.name.replaceAll('&', '&amp;')))
    assert.ok(html.includes(pick.reason))
  }
  assert.match(html, /href="\/dashboard\/preferences"/)
})

test('one photograph for the whole recommendation section prevents repeated imagery', () => {
  const html = render({ skinType: '', concerns: [], preferredServices: ['Laser'] })
  assert.equal((html.match(/<img /g) ?? []).length, 1)
  assert.equal((html.match(/You enjoy laser/g) ?? []).length, 3)
})

test('dashboard recommendations use the live catalog price', () => {
  const catalog = structuredClone(SERVICES_CATALOG)
  for (const category of catalog) for (const treatment of category.treatments) treatment.priceFrom = 123456
  assert.match(render({}, catalog), /₦123,456/)
})

test('unanswered and location-only profiles retain the invitation to answer', () => {
  for (const saved of [null, { preferredLocation: 'Ikoyi' }]) {
    const html = renderToStaticMarkup(createElement(component().DashboardPicks, { preferences: saved, catalog: SERVICES_CATALOG }))
    assert.match(html, /Tell us about your skin/)
    assert.doesNotMatch(html, /Picked for/)
  }
})

test('saved answers with no matching treatment get an honest consultation fallback', () => {
  const html = render({ skinType: 'Custom skin type', concerns: [], preferredServices: [] }, [])
  assert.match(html, /Your answers are saved/)
  assert.match(html, /href="\/consultation"/)
  assert.match(html, /Edit answers/)
  assert.doesNotMatch(html, /₦|<img/)
})

test('dashboard wrapper shows no preference prompt before auth resolves or to guests', () => {
  for (const auth of [
    { isLoading: true, isAuthenticated: true, preferences: null },
    { isLoading: false, isAuthenticated: false, preferences: null },
  ]) {
    assert.equal(renderToStaticMarkup(createElement(component(auth).DashboardForYou)), '')
  }
})

test('dashboard wrapper uses refreshed authenticated preferences', () => {
  const html = renderToStaticMarkup(createElement(component({ isLoading: false, isAuthenticated: true, preferences: answers }).DashboardForYou))
  assert.match(html, /Picked for your next visit/)
  assert.match(html, /For acne/)
})
