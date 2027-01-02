import test from 'node:test'
import assert from 'node:assert/strict'
import {
  CLOUDFLARE_EXPRESSION_LIMIT,
  buildCloudflareExpression,
  countryOptions,
  ipInRanges,
  parseCountry,
  parseIpBlock,
  resolveVisitor,
  visitorHeaders,
} from './access-blocks'

const value = (input: string) => {
  const parsed = parseIpBlock(input)
  return parsed.ok === true ? parsed.value : null
}

test('stores one canonical form of each address and range', () => {
  assert.equal(value(' 8.8.8.8 '), '8.8.8.8')
  assert.equal(value('8.8.8.8/32'), '8.8.8.8')
  assert.equal(value('8.8.8.77/24'), '8.8.8.0/24')
  assert.equal(value('2001:0DB8:0000:0000:0000:0000:0000:0001'), '2001:db8::1')
  assert.equal(value('2001:db8:1:2:3:4:5:6/64'), '2001:db8:1:2::/64')
  assert.equal(value('::ffff:8.8.4.4'), '8.8.4.4')
})

test('refuses malformed, private, over-wide and Cloudflare addresses', () => {
  for (const bad of ['', 'abc', '8.8.8', '8.8.8.256', '08.8.8.8', '8.8.8.8/33', '8.8.8.8/', '8.8.8.8/8/8',
    '1:2:3', '1::2::3', '12345::1', '8.8.8.8} or true', '0.0.0.0/0', '8.0.0.0/8', '::/0', '2001::/16',
    '10.1.2.3', '127.0.0.1', '192.168.1.1', '172.16.0.0/16', '::1', 'fe80::1',
    '104.16.1.1', '172.64.0.0/16', '2606:4700::1']) {
    assert.equal(value(bad), null, bad)
  }
})

test('matches addresses inside ranges only, without mixing IPv4 and IPv6', () => {
  assert.equal(ipInRanges('8.8.8.200', ['8.8.8.0/24']), true)
  assert.equal(ipInRanges('8.8.9.1', ['8.8.8.0/24']), false)
  assert.equal(ipInRanges('8.8.8.130', ['8.8.8.128/25']), true)
  assert.equal(ipInRanges('8.8.8.127', ['8.8.8.128/25']), false)
  assert.equal(ipInRanges('2001:db8:1:2:ffff::9', ['2001:db8:1:2::/64']), true)
  assert.equal(ipInRanges('2001:db8:1:3::9', ['2001:db8:1:2::/64']), false)
  assert.equal(ipInRanges('::ffff:8.8.8.8', ['8.8.8.8']), true)
  assert.equal(ipInRanges(null, ['8.8.8.8']), false)
})

test('accepts real countries only, and never offers the home market', () => {
  assert.equal(parseCountry('in'), 'IN')
  assert.equal(parseCountry('UK'), 'GB')
  for (const bad of ['QQ', 'T1', 'XX', 'India', '', null, 7]) assert.equal(parseCountry(bad), null)
  assert.ok(countryOptions().length > 240)
  assert.ok(!countryOptions().some((c) => c.code === 'NG'))
})

test('a forged Cloudflare header cannot hide the real address on Vercel', () => {
  const headers = new Headers({
    'x-vercel-id': 'iad1::x', 'x-real-ip': '8.8.8.8', 'x-vercel-ip-country': 'IN',
    'cf-connecting-ip': '1.1.1.1', 'cf-ipcountry': 'NG', 'cf-ray': 'forged',
  })
  const visitor = resolveVisitor(headers)
  assert.deepEqual(visitor, { ip: '8.8.8.8', country: 'IN', viaCloudflare: false })
  const next = visitorHeaders(headers, visitor)!
  assert.equal(next.has('cf-connecting-ip'), false)
  assert.equal(next.has('cf-ipcountry'), false)
})

test('behind Cloudflare the visitor is used, never the Cloudflare server', () => {
  const headers = new Headers({
    'x-vercel-id': 'iad1::x', 'x-real-ip': '172.64.1.1', 'x-forwarded-for': '172.64.1.1',
    'x-vercel-ip-country': 'DE', 'x-vercel-ip-city': 'Frankfurt',
    'cf-connecting-ip': '102.89.32.14', 'cf-ipcountry': 'NG',
  })
  const visitor = resolveVisitor(headers, 'DE')
  assert.deepEqual(visitor, { ip: '102.89.32.14', country: 'NG', viaCloudflare: true })
  const next = visitorHeaders(headers, visitor)!
  assert.equal(next.get('x-forwarded-for'), '102.89.32.14')
  assert.equal(next.get('x-real-ip'), '102.89.32.14')
  assert.equal(next.get('x-vercel-ip-country'), 'NG')
  assert.equal(next.get('x-vercel-ip-city'), null)
  // The route reads the corrected headers and reaches the same answer.
  assert.deepEqual(resolveVisitor(next), { ip: '102.89.32.14', country: 'NG', viaCloudflare: false })
})

test('ordinary Vercel requests keep their headers untouched', () => {
  const headers = new Headers({ 'x-vercel-id': 'a', 'x-real-ip': '8.8.8.8', 'x-vercel-ip-country': 'NG' })
  assert.equal(visitorHeaders(headers, resolveVisitor(headers)), null)
})

test('builds one Cloudflare expression that leaves signed service calls open', () => {
  const { expression } = buildCloudflareExpression({ countries: ['PK', 'IN'], ips: ['8.8.8.8', '2001:db8::/48'] })
  assert.equal(
    expression,
    '(ip.src.country in {"IN" "PK"} or ip.src in {8.8.8.8 2001:db8::/48}) and not ' +
      '(starts_with(http.request.uri.path, "/api/webhooks/") or starts_with(http.request.uri.path, "/api/cron/") or ' +
      'starts_with(http.request.uri.path, "/api/internal/") or starts_with(http.request.uri.path, "/api/inbound/"))',
  )
  assert.equal(buildCloudflareExpression({ countries: [], ips: [] }).expression, null)
})

test('keeps within the Cloudflare length limit, dropping the oldest addresses', () => {
  const ips = Array.from({ length: 600 }, (_, i) => `8.${i >> 8}.${i & 255}.1`)
  const { expression, omittedIps } = buildCloudflareExpression({ countries: ['IN'], ips })
  assert.ok(expression!.length <= CLOUDFLARE_EXPRESSION_LIMIT)
  assert.ok(omittedIps > 0 && omittedIps < 600)
  assert.ok(expression!.includes(' 8.0.1.1 ') && !expression!.includes('8.2.87.1'))
})
