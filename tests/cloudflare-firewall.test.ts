import test from 'node:test'
import assert from 'node:assert/strict'
import * as rules from '../lib/access-blocks'
import { load } from './helpers/route-module'

const other = { id: 'other', ref: 'someone-else', expression: 'true' }

function setup({ ruleset = true, status = 200, configured = true, list = ['IN'] } = {}) {
  const calls: { method: string; path: string; body: any }[] = []
  const cloud: { rules: any[] | null } = { rules: ruleset ? [{ ...other }] : null }
  let saved: any = null
  const blocks = { countries: list }
  const fetch = async (url: string, init: any) => {
    const path = url.split('/zones/zone-1/rulesets')[1]
    const body = init.body ? JSON.parse(init.body) : undefined
    calls.push({ method: init.method, path, body })
    assert.equal(init.headers.Authorization, 'Bearer secret-token')
    const reply = (code: number, result?: unknown) => ({
      ok: code < 400, status: code,
      json: async () => ({ success: code < 400, result, errors: code < 400 ? [] : [{ message: 'nope' }] }),
    })
    if (status !== 200) return reply(status)
    if (init.method === 'GET') return cloud.rules ? reply(200, { id: 'set-1', rules: cloud.rules }) : reply(404)
    if (init.method === 'DELETE') cloud.rules = cloud.rules!.filter((r) => !path.endsWith(`/${r.id}`))
    else if (init.method === 'PATCH') {
      cloud.rules = cloud.rules!.map((r) => (path.endsWith(`/${r.id}`) ? { id: r.id, ...body } : r))
    } else if (path === '') cloud.rules = body.rules.map((r: any) => ({ id: 'ours', ...r }))
    else cloud.rules!.push({ id: 'ours', ...body })
    return reply(200, {})
  }
  const api = load(
    'lib/cloudflare-firewall.ts',
    {
      '@/lib/db': {
        sql: async (parts: string[], ...values: any[]) => {
          if (parts.join('').includes('INSERT')) saved = JSON.parse(values[1])
          return saved ? [{ value: saved }] : []
        },
      },
      '@/lib/access-blocks': rules,
      '@/lib/access-blocks-store': {
        listAccessBlocks: async () => blocks.countries.map((value) => ({ kind: 'country', value })),
        toActiveBlocks: (rows: any[]) => ({ countries: rows.map((r) => r.value), ips: [] }),
      },
    },
    {
      fetch,
      AbortSignal,
      process: { env: configured ? { CLOUDFLARE_ZONE_ID: 'zone-1', CLOUDFLARE_FIREWALL_TOKEN: 'secret-token' } : {} },
    },
  )
  return { api, calls, cloud, blocks, saved: () => saved }
}

test('adds, updates and deletes only its own rule', async () => {
  const { api, cloud, blocks } = setup()
  await api.syncCloudflare('admin')
  assert.equal(cloud.rules!.length, 2)
  assert.equal(cloud.rules![1].action, 'block')
  assert.match(cloud.rules![1].expression, /"IN"/)
  assert.equal((await api.getCloudflareState()).inSync, true)

  blocks.countries = ['IN', 'PK']
  assert.equal((await api.getCloudflareState()).inSync, false)
  await api.syncCloudflare('admin')
  assert.equal(cloud.rules!.length, 2)
  assert.match(cloud.rules![1].expression, /"IN" "PK"/)

  blocks.countries = []
  await api.syncCloudflare('admin')
  assert.deepEqual(cloud.rules, [other])
  assert.equal((await api.getCloudflareState()).inSync, true)
})

test('creates the ruleset on a domain that has no custom rules', async () => {
  const { api, cloud } = setup({ ruleset: false })
  await api.syncCloudflare('admin')
  assert.equal(cloud.rules!.length, 1)
})

test('a refused token is reported in plain words, without the token', async () => {
  const { api, saved } = setup({ status: 403 })
  await api.syncCloudflare('admin')
  const state = await api.getCloudflareState()
  assert.equal(state.inSync, false)
  assert.match(state.error, /Zone WAF: Edit/)
  assert.ok(!JSON.stringify(saved()).includes('secret-token'))
})

test('does nothing when Cloudflare is not connected', async () => {
  const { api, calls } = setup({ configured: false })
  await api.syncCloudflare('admin')
  assert.equal(calls.length, 0)
  assert.equal((await api.getCloudflareState()).configured, false)
})
