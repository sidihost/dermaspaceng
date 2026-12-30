import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { addDetailIcons, renderEmailButton, DERMASPACE_SOCIALS, DETAIL_ICONS, EMAIL_BANNERS, emailBannerPath, renderEmailBannerRow, type EmailBanner } from './email-banner'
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

test('banners stay slim: 1280x320, shown at 640x160', () => {
  for (const banner of Object.keys(EMAIL_BANNERS) as EmailBanner[]) {
    const jpg = readFileSync('public' + emailBannerPath(banner))
    let at = 2
    while (jpg[at + 1] < 0xc0 || jpg[at + 1] > 0xc2) at += 2 + jpg.readUInt16BE(at + 2)
    assert.deepEqual([jpg.readUInt16BE(at + 7), jpg.readUInt16BE(at + 5)], [1280, 320], banner)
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

test('every email button is the shared one and there are no badge pills', () => {
  const src = readFileSync('lib/email.ts', 'utf8') + readFileSync('lib/wallet-emails.ts', 'utf8')
  assert.doesNotMatch(src, /<a href="[^"]*" style="[^"]*background-color/)
  assert.doesNotMatch(src, /eyebrow:|border-radius: ?(?:999|20)px;[^"]*font-size: ?[1-9]/)
})

/** What Outlook for Windows draws, and what every other mail app draws. */
function buttonViews(html: string) {
  return {
    outlook: html.match(/<!--\[if mso\]>([\s\S]*?)<!\[endif\]-->/)![1],
    others: html.replace(/<!--\[if mso\]>[\s\S]*?<!\[endif\]-->/g, ''),
  }
}

test('the button is a flat butterfly pill with the same link and label in Outlook', () => {
  const href = 'https://example.com/a?b=1&amp;c=2'
  const html = renderEmailButton(href, 'Book &amp; relax', ORIGIN)
  for (const view of Object.values(buttonViews(html))) {
    assert.equal(view.split(`href="${href}"`).length, 2)
    assert.ok(view.includes('Book &amp; relax'))
    assert.ok(view.includes('#7B2D8E'))
  }
  assert.match(buttonViews(html).others, /btn-butterfly\.png/)
  assert.ok(existsSync('public/images/email/btn-butterfly.png'))
  assert.doesNotMatch(html, /gradient|box-shadow|<svg|border-bottom/i)
  assert.doesNotMatch(renderEmailButton(href, 'Go', ORIGIN, { secondary: true }), /btn-butterfly/)
})

test('the Outlook button grows with a long label but never past the column', () => {
  const size = (label: string) => {
    const [, height, width] = buttonViews(renderEmailButton('https://example.com', label, ORIGIN)).outlook.match(/height:(\d+)px;width:(\d+)px/)!
    return { height: Number(height), width: Number(width) }
  }
  assert.deepEqual(size('Go'), { height: 48, width: 220 })
  assert.deepEqual(size('&amp;&amp;'), size('&&'))
  const long = size('Book your first hydrating facial and full body massage of 2027 &amp; save')
  assert.equal(long.width, 480)
  assert.ok(long.height > 48)
})
