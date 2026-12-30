import assert from 'node:assert/strict'
import test from 'node:test'
import { renderEmailFooter } from './email-footer'

const html = renderEmailFooter('https://example.test')

test('the footer keeps every way to reach Dermaspace', () => {
  for (const text of [
    'Victoria Island', '237b Muri Okunola St', 'Ikoyi', '9 Agbeke Rotinwa Cl', 'Dolphin Ext. Estate',
    'tel:+2349013134945', 'tel:+2349061836625', 'https://wa.me/2349013134945', 'mailto:info@dermaspaceng.com',
    'instagram.com', 'tiktok.com', 'facebook.com', 'threads.com', 'x.com', 'Dermaspace Esthetic &amp; Wellness Centre',
  ]) assert.ok(html.includes(text), text)
})

test('the footer is flat, table-based and loads pictures from the given origin', () => {
  assert.doesNotMatch(html, /<svg|gradient|box-shadow/i)
  for (const [, src] of html.matchAll(/<img src="([^"]+)"/g)) assert.ok(src.startsWith('https://example.test/images/email/'), src)
})

test('the footer stays short: quiet ground, no card rows or slab buttons', () => {
  assert.match(html, /class="ds-footer"[^>]*bgcolor="#F7F1FA"/)
  assert.equal(html.match(/<table/g)?.length, 2)
  assert.doesNotMatch(html, /footer-petals|bgcolor="#7B2D8E"/)
})
