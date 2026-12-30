import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/route-module'
import * as contract from '../lib/cookie-consent'

test('actual pageview endpoint refuses unconsented requests before reading body, sessions or SQL', async () => {
  for (const cookie of ['', 'ds.cookies.consent=accepted', 'ds_consent=%XX',
    `ds_consent=${encodeURIComponent(JSON.stringify({ version: 1, updatedAt: Date.now(), ...contract.NO_OPTIONAL_CONSENT }))}`]) {
    let touched = false
    const NextResponse = class { status: number; constructor(_: unknown, init: { status: number }) { this.status = init.status }; static json() { throw new Error('not needed') } }
    const { POST } = load('app/api/track/pageview/route.ts', {
      'next/server': { NextResponse }, 'next/headers': { cookies() { touched = true; throw new Error('unexpected session lookup') } },
      '@/lib/db': { sql() { touched = true; throw new Error('unexpected SQL') } },
      '@/lib/cookie-consent': contract,
    })
    const response = await POST({ headers: { get: () => cookie }, json() { touched = true; throw new Error('unexpected body read') } })
    assert.equal(response.status, 204)
    assert.equal(touched, false)
  }
})

test('actual endpoint records a consented signed-in visit, resolving identity only from the session', async () => {
  const queries: { text: string; values: unknown[] }[] = []
  const { POST } = load('app/api/track/pageview/route.ts', {
    'next/server': { NextResponse: { json: (value: unknown) => value } },
    'next/headers': { cookies: async () => ({ get: () => ({ value: 'fake-session' }) }) },
    '@/lib/cookie-consent': contract,
    '@/lib/db': { sql: async (strings: TemplateStringsArray, ...values: unknown[]) => {
      queries.push({ text: strings.join('?'), values })
      return [{ user_id: 'fake-user' }]
    } },
  })
  const cookie = `ds_consent=${encodeURIComponent(JSON.stringify({ version: 1, updatedAt: Date.now(), ...contract.NO_OPTIONAL_CONSENT, analytics: true }))}`
  const result = await POST({ headers: { get: (key: string) => key === 'cookie' ? cookie : 'fake-agent' },
    json: async () => ({ path: '/services', title: 'Services', sessionId: 'fake-visit', userId: 'spoofed-user' }) })
  assert.equal(result.ok, true)
  assert.equal(queries.length, 2)
  assert.match(queries[1].text, /INSERT INTO page_views/)
  assert.equal(queries[1].values[0], 'fake-user')
  assert.ok(!queries[1].values.includes('spoofed-user'))
})

test('signup funnel writer cannot silently bypass analytics consent', async () => {
  let touched = false
  const { recordSignupJourneyEvent } = load('lib/signup-journey.ts', {
    '@/lib/cookie-consent': contract,
    '@/lib/db': { sql() { touched = true; throw new Error('unexpected SQL') } },
    '@/lib/signup-journey-helpers': { sanitizeSignupEventInput() { touched = true; throw new Error('unexpected payload processing') } },
  })
  const recorded = await recordSignupJourneyEvent({ step: 'details', eventType: 'opened' })
  assert.equal(recorded, false)
  assert.equal(touched, false)
})


test('consented signup funnel events still reach the existing telemetry writer', async () => {
  let writes = 0
  const { recordSignupJourneyEvent } = load('lib/signup-journey.ts', {
    '@/lib/cookie-consent': contract,
    '@/lib/db': { sql: async () => { writes++; return [] } },
    '@/lib/signup-journey-helpers': { sanitizeSignupEventInput: (input: Record<string, unknown>) => input },
  })
  const cookie = `ds_consent=${encodeURIComponent(JSON.stringify({ version: 1, updatedAt: Date.now(), ...contract.NO_OPTIONAL_CONSENT, analytics: true }))}`
  const recorded = await recordSignupJourneyEvent({
    request: { headers: { get: () => cookie } },
    attemptId: 'fake-attempt', step: 'details', eventType: 'opened', metadata: {},
  })
  assert.equal(recorded, true)
  assert.equal(writes, 4) // existing table + 2 index checks, then one event insert
})

test('signup journey endpoint refuses missing consent before IP parsing or rate limiting', async () => {
  let touched = false
  const NextResponse = class { status: number; constructor(_: unknown, init: { status: number }) { this.status = init.status } }
  const { POST } = load('app/api/auth/signup-journey/route.ts', {
    'next/server': { NextResponse },
    '@/lib/cookie-consent': contract,
    '@/lib/redis': { rateLimit() { touched = true; throw new Error('unexpected rate limit') } },
    '@/lib/geolocation': { extractClientIpFromHeaders() { touched = true; throw new Error('unexpected IP lookup') } },
    '@/lib/signup-journey': { recordSignupJourneyEvent() { touched = true; throw new Error('unexpected telemetry') } },
  })
  const response = await POST({ headers: { get: () => '' } })
  assert.equal(response.status, 204)
  assert.equal(touched, false)
})
