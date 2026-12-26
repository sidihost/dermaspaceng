import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { EMAIL_BANNERS, emailBannerPath, renderEmailBannerRow, type EmailBanner } from './email-banner'
import { getEmailTemplate } from './email'

const ORIGIN = 'https://www.dermaspaceng.com'

test('every banner has its picture and readable alt text', () => {
  for (const banner of Object.keys(EMAIL_BANNERS) as EmailBanner[]) {
    assert.ok(existsSync('public' + emailBannerPath(banner)), banner)
    const row = renderEmailBannerRow(banner, ORIGIN)
    assert.ok(row.includes(`alt="${EMAIL_BANNERS[banner]}"`))
    assert.match(row, /bgcolor="#7B2D8E"/)
  }
})

test('feature row pictures exist', () => {
  const used = [...readFileSync('lib/email.ts', 'utf8').matchAll(/tile: '(\w+)'/g)].map(m => m[1])
  assert.ok(used.length > 0)
  for (const tile of used) assert.ok(existsSync(`public/images/email/tile-${tile}.jpg`), tile)
})

test('the shell picks a banner from the sender, an explicit one wins, and null removes it', () => {
  assert.match(getEmailTemplate('<p>x</p>', { sender: 'security' }), /banner-security\.jpg/)
  assert.match(getEmailTemplate('<p>x</p>', { sender: 'bookings', banner: 'consultation' }), /banner-consultation\.jpg/)
  assert.doesNotMatch(getEmailTemplate('<p>x</p>', { sender: 'bookings', banner: null }), /banner-/)
})

test('every email links the Dermaspace social accounts and keeps the flat style', () => {
  const html = getEmailTemplate('<p>x</p>', { sender: 'support' })
  assert.match(html, /instagram\.com\/dermaspace\.ng/)
  assert.match(html, /x\.com\/DermaspaceN/)
  assert.doesNotMatch(html, /box-shadow|text-shadow|gradient|sparkle|zap/i)
})
