import assert from 'node:assert/strict'
import { test } from 'node:test'
import { z } from 'zod'
import { SERVICES_CATALOG } from '@/lib/services-catalog'
import * as serviceSearch from '@/lib/service-search'
import { load } from './helpers/route-module'

function route({ vector = async () => [] as unknown[], posts = async () => [] as unknown[] } = {}) {
  return load('app/api/search/semantic/route.ts', {
    'next/server': { NextResponse: Response },
    zod: { z },
    '@/lib/vector': { semanticSearch: vector },
    '@/lib/services-catalog-db': { getMergedCatalog: async () => SERVICES_CATALOG },
    '@/lib/blog': { getPublishedPosts: posts },
    '@/lib/service-search': serviceSearch,
  }, { Date, Response })
}

async function ask(r: ReturnType<typeof route>, body: unknown) {
  const res = await r.POST(new Request('http://x', { method: 'POST', body: JSON.stringify(body) }))
  return { status: res.status, body: await res.json() }
}

test('answers from the catalog when the vector index is empty or down', async () => {
  for (const vector of [async () => [], async () => { throw new Error('down') }]) {
    const { body } = await ask(route({ vector }), { query: 'acne facial', kinds: ['service', 'blog'] })
    assert.match(body.results[0].title, /Acne Facial/)
    assert.ok(body.results.length <= 8)
  }
})

test('still answers when the blog cannot be read', async () => {
  const { body } = await ask(route({ posts: async () => { throw new Error('no table') } }), { query: 'massage' })
  assert.ok(body.results.length > 0)
})

test('index entries get the current price and a link that opens, and removed ones are dropped', async () => {
  const entry = (sourceId: string) => ({
    type: 'service', sourceId, title: 'Old name', url: '/services/dermaspace-peels#x', score: 0.9, priceFrom: 1,
  })
  const vector = async () => [entry('dermaspace-peels/cosmelan-peel'), entry('dermaspace-peels/gone')]
  const { body } = await ask(route({ vector }), { query: 'melasma' })
  assert.equal(body.results.length, 1)
  assert.equal(body.results[0].title, 'Cosmelan Peel')
  assert.equal(body.results[0].url, '/booking')
  assert.notEqual(body.results[0].priceFrom, '₦1')
})

test('keeps to the limit and the kinds asked for, and refuses a bad request', async () => {
  const posts = async () => [{ slug: 'm', title: 'Massage guide', excerpt: null, tags: null, cover_image_url: null, reading_minutes: 3 }]
  const both = await ask(route({ posts }), { query: 'massage', limit: 3 })
  assert.equal(both.body.results.length, 3)
  assert.equal(both.body.results.at(-1).kind, 'blog')
  const only = await ask(route({ posts }), { query: 'massage', kinds: ['blog'] })
  assert.deepEqual(only.body.results.map((r: { kind: string }) => r.kind), ['blog'])
  assert.equal((await ask(route(), { query: 'a' })).status, 400)
})
