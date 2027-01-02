import test from 'node:test'
import assert from 'node:assert/strict'
import * as rules from '../lib/access-blocks'
import * as geo from '../lib/geo-blocking'
import { load } from './helpers/route-module'

const NextResponse = {
  json: (body: any, options?: { status?: number }) => ({ body, status: options?.status ?? 200 }),
}

function setup({ role = 'admin', crossSite = false, missing = false } = {}) {
  const blocks: any[] = []
  const syncs: string[] = []
  const log: string[] = []
  const missingTable = () => {
    if (missing) throw Object.assign(new Error('missing'), { code: '42P01' })
  }
  const api = load('app/api/admin/access-blocks/route.ts', {
    'next/server': { NextResponse },
    '@/lib/auth': {
      requireAdmin: async () => {
        if (role !== 'admin') throw new Error('Unauthorized')
        return { id: 'admin-1', role }
      },
    },
    '@/lib/api-guard': {
      requireSameOrigin: () => (crossSite ? { status: 403, body: { error: 'cross-site' } } : null),
      parseJsonBody: async (request: any) => ({ ok: true, data: request.body }),
    },
    '@/lib/activity-log': { logStaffActivity: async (entry: any) => void log.push(entry.description) },
    '@/lib/geo-blocking': geo,
    '@/lib/access-blocks': rules,
    '@/lib/access-gate': { BUILT_IN_BLOCKS: { countries: ['IN', 'BD'], ips: [] } },
    '@/lib/access-blocks-store': {
      isMissingTable: (err: any) => err?.code === '42P01',
      listAccessBlocks: async () => (missingTable(), [...blocks]),
      addAccessBlock: async (input: any) => {
        missingTable()
        if (blocks.some((b) => b.value === input.value)) return false
        blocks.push({ id: String(blocks.length + 1), ...input })
        return true
      },
      removeAccessBlock: async (id: string) => {
        const index = blocks.findIndex((b) => b.id === id)
        return index < 0 ? null : blocks.splice(index, 1)[0]
      },
    },
    '@/lib/cloudflare-firewall': {
      getCloudflareState: async () => ({ configured: false }),
      syncCloudflare: async (id: string) => void syncs.push(id),
    },
  })
  const request = (body?: unknown, query = '') => ({
    body,
    url: `https://site.test/api/admin/access-blocks${query}`,
    headers: new Headers({ 'x-vercel-id': 'a', 'x-real-ip': '8.8.8.8', 'x-vercel-ip-country': 'FR' }),
  })
  return { api, blocks, syncs, log, request }
}

test('only admins can see or change the list, and only from the site itself', async () => {
  for (const role of ['staff', 'user']) {
    const { api, request, blocks } = setup({ role })
    assert.equal((await api.GET(request())).status, 403)
    assert.equal((await api.POST(request({ kind: 'country', value: 'IN' }))).status, 403)
    assert.equal((await api.PUT(request())).status, 403)
    assert.equal((await api.DELETE(request(undefined, '?id=1'))).status, 403)
    assert.equal(blocks.length, 0)
  }
  const { api, request, blocks } = setup({ crossSite: true })
  assert.equal((await api.POST(request({ kind: 'country', value: 'IN' }))).status, 403)
  assert.equal(blocks.length, 0)
})

test('blocks, records, syncs and unblocks', async () => {
  const { api, request, blocks, syncs, log } = setup()
  assert.equal((await api.POST(request({ kind: 'country', value: 'IN' }))).status, 201)
  assert.equal((await api.POST(request({ kind: 'ip', value: '9.9.9.9/24', note: ' spam ' }))).status, 201)
  assert.equal(blocks[1].value, '9.9.9.0/24')
  assert.equal(blocks[1].note, 'spam')
  assert.equal((await api.POST(request({ kind: 'country', value: 'IN' }))).status, 409)
  assert.equal((await api.DELETE(request(undefined, '?id=1'))).status, 200)
  assert.equal(blocks.length, 1)
  assert.equal(syncs.length, 3)
  assert.deepEqual(log, ['Blocked India', 'Blocked 9.9.9.0/24', 'Unblocked India'])
})

test('an admin cannot lock out the home market or themselves', async () => {
  const { api, request, blocks } = setup()
  for (const body of [
    { kind: 'country', value: 'NG', confirmed: true },
    { kind: 'country', value: 'FR', confirmed: true },
    { kind: 'ip', value: '8.8.8.8' },
    { kind: 'ip', value: '8.8.0.0/16' },
    { kind: 'ip', value: 'nonsense' },
    { kind: 'country', value: 'QQ' },
    { kind: 'other', value: 'IN' },
  ]) {
    assert.equal((await api.POST(request(body))).status, 400, JSON.stringify(body))
  }
  assert.equal(blocks.length, 0)
})

test('a country customers book from needs a second yes', async () => {
  const { api, request, blocks } = setup()
  const first = await api.POST(request({ kind: 'country', value: 'GB' }))
  assert.equal(first.status, 409)
  assert.equal(first.body.needsConfirmation, true)
  assert.equal(blocks.length, 0)
  assert.equal((await api.POST(request({ kind: 'country', value: 'GB', confirmed: true }))).status, 201)
})

test('before the database update the built-in countries show and nothing can change', async () => {
  const { api, request } = setup({ missing: true })
  const list = await api.GET(request())
  assert.equal(list.body.ready, false)
  assert.equal(list.body.blocks.map((b: any) => b.value).join(), 'IN,BD')
  assert.equal((await api.POST(request({ kind: 'country', value: 'RU' }))).status, 503)
})
