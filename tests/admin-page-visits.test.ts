import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { maskVisitedUrl, sanitizePageVisit, encodePageVisitCursor, decodePageVisitCursor } from '../lib/admin-page-visits'

test('full non-sensitive paths are retained rather than truncated', () => {
  const path = '/services/' + 'long-readable-service-name-'.repeat(16)
  assert.equal(maskVisitedUrl(path), path)
  assert.equal(maskVisitedUrl('/services?category=facials&sort=price'), '/services?category=facials&sort=price')
})

test('sensitive query values, mixed-case and encoded keys, duplicates and fragments are masked', () => {
  for (const key of ['token', 'access_token', 'refreshToken', 'CODE', 'secret', 'reset_code', 'password', 'api_key', 'sessionId', 'signature', '%74oken', 'authorization', 'jwt']) {
    const masked = maskVisitedUrl(`/signin?${key}=private-value&category=facials&${key}=second-value#id_token=third-value`)
    for (const value of ['private-value', 'second-value', 'third-value']) assert.ok(!masked.includes(value), key)
    assert.ok(masked.includes('category=facials'))
    assert.ok(masked.includes('[redacted]'))
  }
  assert.equal(maskVisitedUrl('https://name:password@example.com/path'), 'https://[redacted]@example.com/path')
})

test('nested redirect URLs and referrers cannot leak credentials', () => {
  const visit = {id:'99',path:'/signin?next=%2Fverify%3Fcode%3Dnested-private',title:'/verify?token=title-private',referrer:'https://example.com/reset?secret=referrer-private',created_at:'2026-12-30T12:00:00.123456Z'}
  const safe = JSON.stringify(sanitizePageVisit(visit))
  for (const secret of ['nested-private', 'title-private', 'referrer-private']) assert.ok(!safe.includes(secret))
  assert.equal(sanitizePageVisit({...visit,referrer:null,title:null}).referrer, null)
})

test('keyset cursor round-trips exact microseconds and bigint ids', () => {
  const visit = {id:'9007199254740993',path:'/',title:null,referrer:null,created_at:'2026-12-30T12:00:00.123456Z'}
  assert.deepEqual(decodePageVisitCursor(encodePageVisitCursor(visit)), {at:visit.created_at,id:visit.id})
  assert.equal(decodePageVisitCursor(null), null)
})

test('malformed and out-of-range cursors are rejected before a SQL cast', () => {
  for (const value of ['not-json', 'x'.repeat(513), 'bad +/=']) assert.throws(()=>decodePageVisitCursor(value))
  for (const cursor of [null, {}, {at:'bad',id:'1'}, {at:'2026-02-31T12:00:00Z',id:'1'}, {at:'2026-12-30T12:00:00Z',id:'-1'}, {at:'2026-12-30T12:00:00Z',id:'9223372036854775808'}, {at:'2026-12-30T12:00:00Z',id:'1 OR 1=1'}]) {
    assert.throws(()=>decodePageVisitCursor(Buffer.from(JSON.stringify(cursor)).toString('base64url')))
  }
})

test('history is admin-gated, parameterized and paginated beyond the old 25-row summary', () => {
  const route = readFileSync('app/api/admin/users/[userId]/page-visits/route.ts','utf8')
  assert.ok(route.indexOf('await requireAdmin()') < route.indexOf('SELECT'))
  assert.match(route, /status: 401/)
  assert.match(route, /status: 400/)
  assert.match(route, /status: 404/)
  assert.match(route, /Cache-Control.*private, no-store/)
  assert.match(route, /PAGE_SIZE = 50/)
  assert.match(route, /ORDER BY page_views.created_at DESC, page_views.id DESC/)
  assert.match(route, /\(created_at, id\) < \(\$\{cursor.at\}::timestamptz, \$\{cursor.id\}::bigint\)/)
  assert.match(route, /visits: visits.map\(sanitizePageVisit\)/)
  const summary = readFileSync('app/api/admin/users/[userId]/route.ts','utf8')
  assert.match(summary, /pageViews: .*map\(sanitizePageVisit\)/)
})
