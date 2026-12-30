import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { CONSENT_COOKIE, CONSENT_VERSION } from './cookie-consent'
import { UMAMI_BEFORE_SEND, UMAMI_BEFORE_SEND_SCRIPT } from './umami-before-send'

function load(href = 'https://www.dermaspaceng.com/', consent: unknown = { version: CONSENT_VERSION, analytics: true, updatedAt: Date.now() }) {
  const window: Record<string, any> = {}
  const { origin } = new URL(href)
  vm.runInNewContext(UMAMI_BEFORE_SEND_SCRIPT, { window, URL, document: { cookie: `${CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify(consent))}` }, location: { href, origin } })
  return window[UMAMI_BEFORE_SEND] as (type: string, payload: any) => any
}

test('drops admin and staff pages', () => {
  const hook = load()
  for (const url of [
    '/admin', '/admin/', '/admin/bookings/abc?tab=1', '/admin?x=1', '/staff', '/staff/clients',
    'https://www.dermaspaceng.com/admin/complaints',
  ]) assert.equal(hook('event', { url }), null, url)
})

test('keeps customer pages, including names that only start the same', () => {
  const hook = load()
  for (const url of ['/', '/services', '/administrator', '/staffing', '/blog/admin', '/booking?next=/admin']) {
    const payload = { url }
    assert.equal(hook('event', payload), payload, url)
  }
})

test('uses the page address when the event has no url', () => {
  assert.equal(load('https://www.dermaspaceng.com/admin/users')('identify', {}), null)
  const payload = {}
  assert.equal(load('https://www.dermaspaceng.com/services')('identify', payload), payload)
})

test('drops every event without current analytics consent', () => {
  for (const consent of [null, {}, { version: 1, analytics: false, updatedAt: Date.now() }, { version: 0, analytics: true, updatedAt: Date.now() }, { version: 1, analytics: true, updatedAt: 1 }]) {
    assert.equal(load('https://www.dermaspaceng.com/', consent)('event', { url: '/' }), null)
  }
})
