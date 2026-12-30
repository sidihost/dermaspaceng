import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SERVICES_CATALOG } from './services-catalog'
import { categoryHit, groupHits, searchCatalog, searchPosts, sectionUrl } from './service-search'

const names = (q: string) => searchCatalog(q, SERVICES_CATALOG).map((h) => h.title)
const first = (q: string) => searchCatalog(q, SERVICES_CATALOG)[0]

test('everyday words reach the right treatment', () => {
  assert.match(first('I get breakouts before my period').title, /Acne/)
  assert.ok(names('dark marks').some((n) => /Depigmentation|Cosmelan/.test(n)))
  assert.ok(names('my back hurts').some((n) => /Massage/.test(n)))
  assert.ok(names('losing my hair').every((n) => /Hairline/.test(n)))
  assert.match(first('pregnant').title, /Pregnancy/)
  assert.ok(names('dry, itchy patches').some((n) => /Hydro|Hydra/.test(n)))
  assert.ok(names('something for my husband').some((n) => /Gentleman/.test(n)))
  assert.ok(names('Hands and feet').some((n) => /Pedicure/.test(n)))
})

test('names match while half typed or slightly misspelt', () => {
  assert.ok(names('mass').every((n) => /Massage/.test(n)))
  assert.ok(names('masage').some((n) => /Massage/.test(n)))
  assert.equal(first('hot stone').title, 'Hot Stone Massage')
  assert.ok(names('brazilian wax')[0].includes('Wax'))
})

test('a single visit is offered before a bundle of the same thing', () => {
  assert.equal(first('deep tissue massage').title, 'Deep Tissue Massage')
})

test('things the spa does not do find nothing', () => {
  for (const q of ['plumber', 'car insurance', 'zzzz', 'the and for', '??']) assert.deepEqual(names(q), [], q)
})

test('every answer links to a page that exists, with a price', () => {
  const pages = ['/services/facial-treatments', '/services/body-treatments', '/services/nail-care', '/services/waxing',
    '/services/laser-hair-removal', '/services/laser-package-deals', '/laser-tech#carbon-peel', '/packages', '/booking']
  for (const c of SERVICES_CATALOG) assert.ok(pages.includes(sectionUrl(c.slug)), c.slug)
  assert.equal(sectionUrl('added-by-an-admin'), '/booking')
  assert.match(first('acne facial').priceFrom ?? '', /^₦\d/)
})

test('answers are laid out by section, best first, with articles last', () => {
  const post = { slug: 'a', title: 'Acne in the heat', excerpt: null, tags: null, cover_image_url: null, reading_minutes: 4 }
  const [article] = searchPosts('acne', [post])
  const hits = [article, ...searchCatalog('acne', SERVICES_CATALOG), categoryHit(SERVICES_CATALOG[0], 1)]
  const groups = groupHits(hits)
  assert.equal(groups[0].title, 'Facial Treatments')
  assert.equal(groups[0].tagline, SERVICES_CATALOG[0].tagline)
  assert.equal(groups.at(-1)?.key, 'reading')
  assert.equal(groups.at(-1)?.hits[0].url, '/blog/a')
  assert.equal(groups.flatMap((g) => g.hits).length, hits.length - 1)
})
