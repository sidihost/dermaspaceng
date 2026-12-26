import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import {
  renderNewsletterCampaignEmail,
  renderNewsletterWelcomeEmail,
  renderChristmasEmail,
  renderNewYearEmail,
  newYearGreetingYear,
} from './email'

const campaign = {
  to: 'preview@example.invalid',
  subject: 'Your Dermaspace update',
  preheader: 'A quiet moment of care.',
  headline: 'This month at Dermaspace',
  bodyHtml: '<p>Our original <strong>admin-authored copy</strong>.</p><ul><li>A skin note</li></ul>',
  ctaLabel: 'Book a visit',
  ctaUrl: 'https://dermaspaceng.com/booking?from=newsletter&test=1',
  unsubscribeUrl: 'https://dermaspaceng.com/unsubscribe?token=fixture&source=email',
}

test('campaign adds the news banner without changing saved rich body HTML', () => {
  const html = renderNewsletterCampaignEmail(campaign)
  assert.ok(html.includes(campaign.bodyHtml))
  assert.ok(html.indexOf('banner-newsletter.jpg') < html.indexOf('<h1'))
  assert.match(html, /https:\/\/(?:www\.)?dermaspaceng\.com\/images\/email\/banner-newsletter\.jpg/)
  assert.match(html, /width="640" style="display: block; width: 100%; max-width: 640px; height: auto/)
  assert.match(html, /from=newsletter&amp;test=1/)
  assert.match(html, /token=fixture&amp;source=email/)
  assert.match(html, />Unsubscribe<\/a>/)
})

test('campaign respects existing admin images and optional fields', () => {
  for (const image of ['<img src="https://example.invalid/photo.jpg" alt="Custom art">', '<IMG src="https://example.invalid/photo.jpg">']) {
    const html = renderNewsletterCampaignEmail({
      ...campaign, bodyHtml: image + campaign.bodyHtml,
      headline: null, preheader: null, ctaLabel: null, ctaUrl: null,
    })
    assert.ok(html.includes(image + campaign.bodyHtml))
    assert.ok(!html.includes('/images/email/banner-'))
    assert.ok(!html.includes('<h1'))
    assert.ok(!html.includes('>Book a visit<'))
    assert.match(html, />Unsubscribe<\/a>/)
  }
})

test('campaign escapes user-controlled text fields', () => {
  const html = renderNewsletterCampaignEmail({
    ...campaign, headline: '<script>headline</script>',
    preheader: '<img src=x>', ctaLabel: 'Book <now>',
  })
  assert.match(html, /&lt;script&gt;headline&lt;\/script&gt;/)
  assert.match(html, /&lt;img src=x&gt;/)
  assert.match(html, /Book &lt;now&gt;/)
})

test('welcome, Christmas and New Year retain useful live copy and links with images blocked', () => {
  const welcome = renderNewsletterWelcomeEmail()
  const christmas = renderChristmasEmail({
    firstName: 'Ada <&>', year: 2026,
    storyUrl: 'https://dermaspaceng.com/christmas?token=fixture&source=email',
  })
  const newYear = renderNewYearEmail({
    firstName: 'Ada <&>', year: 2027,
    wrapUrl: 'https://dermaspaceng.com/new-year?token=fixture&source=email',
  })
  for (const [html, asset] of [[welcome, 'email/banner-welcome'], [newYear, 'new-year-2027-flyer']]) {
    assert.match(html, new RegExp(asset + '\\.jpg'))
    assert.match(html, /alt="[^"]+"/)
    const blocked = html.replace(/<img\b[^>]*>/gi, '')
    assert.match(blocked, /<h1 /)
    assert.match(blocked, /href="https:\/\/(?:www\.)?dermaspaceng\.com\/booking"/)
    assert.match(blocked, /Victoria Island/)
    assert.match(blocked, /Ikoyi/)
    assert.ok(!/box-shadow|linear-gradient|radial-gradient|sparkles|zap/i.test(html))
    assert.ok(Buffer.byteLength(html) < 102_400, 'below Gmail clipping limit')
  }
  assert.match(welcome, /Skin notes/)
  assert.ok(!/Weekly|discount|exclusive offer/i.test(welcome))
  assert.ok(!christmas.includes('christmas-gift-flyer'))
  assert.match(christmas, /Merry Christmas, Ada &lt;&amp;&gt;\./)
  assert.match(christmas, /Season&rsquo;s greetings &middot; 2026/)
  assert.match(christmas, /token=fixture&amp;source=email/)
  assert.match(christmas, /\/gift-cards"/)
  assert.match(newYear, /Happy New Year, Ada &lt;&amp;&gt;\./)
  assert.match(newYear, /token=fixture&amp;source=email/)
})

test('flyer assets exist and festive starters remain editable, unsent bodies', () => {
  for (const file of ['new-year-2027-flyer']) {
    assert.ok(existsSync('public/images/' + file + '.jpg'))
  }
  const page = readFileSync('app/admin/newsletter/page.tsx', 'utf8')
  const starter = page.slice(page.indexOf("id: 'new-year'"), page.indexOf("id: 'monthly'"))
  assert.ok(!page.includes("id: 'christmas'"))
  assert.ok(!existsSync('public/images/christmas-gift-flyer.jpg'))
  assert.match(starter, /new-year-2027-flyer\.jpg/)
  assert.match(starter, /ctaLabel: 'Book your first visit of 2027'/)
  assert.match(starter, /width="576" height="920"/)
  assert.ok(!/discount|₦|\d+%\s*off|sendNewsletter|fetch\(/i.test(starter.replaceAll('No offer or discount.', '')))
  assert.match(page, /setForm\(prev => \(\{ \.\.\.prev, \.\.\.tpl.fill, audience: prev.audience \}\)\)/)
})

test('a New Year greeting sent on New Year\'s Eve is for the coming year, in Lagos time', () => {
  assert.equal(newYearGreetingYear(new Date('2026-12-31T12:00:00Z')), 2027)
  assert.equal(newYearGreetingYear(new Date('2026-12-31T23:30:00Z')), 2027)
  assert.equal(newYearGreetingYear(new Date('2027-01-01T08:00:00Z')), 2027)
})

test('the 2027 flyer never appears in another year\'s greeting', () => {
  const html = renderNewYearEmail({ firstName: 'Ada', year: 2028, wrapUrl: 'https://dermaspaceng.com/new-year' })
  assert.ok(!html.includes('new-year-2027-flyer'))
  assert.match(html, /Hello 2028/)
})
