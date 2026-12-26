import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { addDetailIcons, DERMASPACE_SOCIALS, DETAIL_ICONS, EMAIL_BANNERS, emailBannerPath, renderEmailBannerRow, type EmailBanner } from './email-banner'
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
  for (const tile of used) assert.ok(existsSync(`public/images/email/tile-${tile}.png`), tile)
})

test('the shell picks a banner from the sender, an explicit one wins, and null removes it', () => {
  assert.match(getEmailTemplate('<p>x</p>', { sender: 'security' }), /banner-security\.jpg/)
  assert.match(getEmailTemplate('<p>x</p>', { sender: 'bookings', banner: 'consultation' }), /banner-consultation\.jpg/)
  assert.doesNotMatch(getEmailTemplate('<p>x</p>', { sender: 'bookings', banner: null }), /banner-/)
})

test('every email links the Dermaspace social accounts and keeps the flat style', () => {
  const html = getEmailTemplate('<p>x</p>', { sender: 'support' })
  for (const s of DERMASPACE_SOCIALS) assert.ok(html.includes(`href="${s.url}"`) && html.includes(s.handle), s.name)
  assert.doesNotMatch(html, /box-shadow|text-shadow|gradient|sparkle|zap/i)
})

test('no email relies on inline SVG, and every shared picture exists', () => {
  const html = getEmailTemplate('<tr><td style="color: #666;">Date:</td></tr>', { sender: 'support' })
  assert.doesNotMatch(html, /<svg/i)
  const files = [...html.matchAll(/\/images\/email\/([\w.-]+)/g)].map(m => m[1])
  assert.ok(files.includes('icon-date.png'))
  for (const file of files) assert.ok(existsSync(`public/images/email/${file}`), file)
})

test('detail icons mark known labels only and keep the text', () => {
  const out = addDetailIcons('<tr><td style="width: 100px;">Location:</td><td style="x">Date</td></tr><tr><td style="x">constructor</td></tr>', ORIGIN)
  assert.match(out, /icon-location\.png[^>]*>Location:/)
  assert.ok(out.includes('<td style="x">Date</td>'))
  assert.equal(out.match(/<img/g)?.length, 1)
})

test('all detail icon files exist, and no template draws with inline SVG', () => {
  for (const [label, icon] of DETAIL_ICONS) assert.ok(existsSync(`public/images/email/icon-${icon}.png`), label)
  for (const file of ['lib/email.ts', 'lib/wallet-emails.ts']) assert.doesNotMatch(readFileSync(file, 'utf8'), /<svg/i)
})
