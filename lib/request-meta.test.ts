import test from 'node:test'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import { getRequestGeo } from './request-meta'

function req(headers: Record<string, string> = {}, cf?: object) {
  return Object.assign(new NextRequest('https://example.com', { headers }), { cf })
}

test('request metadata reads Cloudflare headers before Vercel', () => {
  assert.deepEqual(getRequestGeo(req({
    'cf-connecting-ip': '102.89.32.14', 'x-forwarded-for': '1.1.1.1',
    'cf-ipcountry': 'NG', 'cf-ipcity': 'Ibadan%20North', 'cf-region': 'Oyo',
    'x-vercel-ip-country': 'US', 'x-vercel-ip-city': 'Boston',
    'x-vercel-ip-country-region': 'MA',
  })), { ip: '102.89.32.14', country: 'NG', city: 'Ibadan North', region: 'Oyo' })
})

test('request metadata reads native cf when available, with per-field header fallbacks', () => {
  assert.deepEqual(getRequestGeo(req({
    'cf-ipcountry': 'US', 'cf-region': 'Oyo',
  }, { country: 'NG', city: 'Ibadan' })),
  { ip: null, country: 'NG', city: 'Ibadan', region: 'Oyo' })
})

test('Vercel and local requests retain their existing metadata behavior', () => {
  assert.deepEqual(getRequestGeo(req({
    'x-real-ip': '1.1.1.1', 'x-vercel-ip-country': 'GB',
    'x-vercel-ip-city': 'London', 'x-vercel-ip-country-region': 'England',
  })), { ip: '1.1.1.1', country: 'GB', city: 'London', region: 'England' })
  assert.deepEqual(getRequestGeo(req()), { ip: null, country: null, city: null, region: null })
})
