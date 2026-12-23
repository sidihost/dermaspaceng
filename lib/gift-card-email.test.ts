import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import {
  formatGiftCardEmailAmount,
  giftCardEmailArtPath,
  giftCardEmailLogoPath,
  renderGiftCardEmailCard,
} from './gift-card-email'
import { findGiftCardDesignById, GIFT_CARD_OCCASION_META_LIST } from './gift-card-templates'
import {
  buildGiftCardConfirmationEmailHtml,
  buildGiftCardPaymentReceiptEmailHtml,
  buildGiftCardRequestToAdminEmailHtml,
  buildGiftCardToRecipientEmailHtml,
} from './email'

const origin = 'https://dermaspaceng.com'

describe('email gift card', () => {
  it('uses the card colour, occasion photo and naira sign from the screen card', () => {
    const html = renderGiftCardEmailCard({
      design: findGiftCardDesignById('emerald'),
      amount: 1250000,
      recipientName: 'Riley Jordan',
      senderName: 'Sam Jordan',
      occasion: 'Self-Care',
      origin,
    })
    assert.match(html, /background-color: #184E3F/)
    assert.match(html, /background-color: #2A6F5B/)
    assert.ok(html.includes(`src="${origin}/images/gift-card-email/self-care-v1.png"`))
    assert.ok(html.includes(`src="${origin}${giftCardEmailLogoPath()}"`))
    assert.ok(html.includes('&#8358;1,250,000'))
    assert.ok(html.includes('Self-Care Ritual</p>'))
    assert.ok(html.includes('alt="Self-Care photo"'))
  })

  it('stays flat, with no gold accent, gradients or shadows', () => {
    const html = renderGiftCardEmailCard({ design: findGiftCardDesignById('royal'), amount: 5000, origin })
    assert.ok(!/E5C896/i.test(html))
    assert.ok(!/gradient|box-shadow|text-shadow/i.test(html))
    assert.ok(html.includes('Signature Edition</p>'))
    assert.ok(html.includes('/images/gift-card-email/classic-v1.png'))
  })

  it('escapes names and keeps a hyphenated name whole', () => {
    const html = renderGiftCardEmailCard({
      design: findGiftCardDesignById('royal'),
      amount: 5000,
      recipientName: 'Oluwaseun Adebayo-Williams',
      senderName: 'Sam <script>alert(1)</script>',
      origin,
    })
    assert.ok(!html.includes('<script>'))
    assert.ok(html.includes('Sam &lt;script&gt;'))
    assert.ok(html.includes('<span style="white-space: nowrap;">Adebayo-Williams</span>'))
  })

  it('has a photo file for every occasion and the logo', () => {
    const motifs = [...GIFT_CARD_OCCASION_META_LIST.map((m) => m.id), 'classic' as const]
    for (const path of [...motifs.map(giftCardEmailArtPath), giftCardEmailLogoPath()]) {
      assert.ok(path.endsWith('.png'), path)
      assert.ok(existsSync(join(process.cwd(), 'public', path)), path)
    }
  })

  it('formats naira with the real sign', () => {
    assert.equal(formatGiftCardEmailAmount(50000), '&#8358;50,000')
    assert.equal(formatGiftCardEmailAmount(-3), '&#8358;0')
  })
})

describe('gift card emails', () => {
  const recipient = buildGiftCardToRecipientEmailHtml({
    recipientEmail: 'riley@example.test',
    recipientName: 'Riley Jordan',
    senderName: 'Sam Jordan',
    amount: 50000,
    occasion: 'Birthday',
    designId: 'burgundy',
    personalMessage: 'Enjoy',
    giftCardRef: 'GIFT-DEMO-1042',
  })
  const receipt = buildGiftCardPaymentReceiptEmailHtml({
    userEmail: 'sam@example.test',
    userName: 'Sam Jordan',
    amount: 50000,
    recipientName: 'Riley Jordan',
    occasion: 'Anniversary',
    designName: 'Deep Velvet',
    transactionRef: 'PSK-1',
    paymentDate: '23 December 2026',
  })
  const confirmation = buildGiftCardConfirmationEmailHtml({
    userEmail: 'sam@example.test',
    userName: 'Sam Jordan',
    amount: 50000,
    recipientName: 'Riley Jordan',
    occasion: 'Wedding',
    designId: 'sapphire',
  })
  const admin = buildGiftCardRequestToAdminEmailHtml({
    amount: 50000, design: 'onyx', occasion: "Valentine's", font: 'modern',
    recipientName: 'Riley Jordan', recipientEmail: 'riley@example.test', recipientPhone: '',
    senderName: 'Sam Jordan', senderEmail: 'sam@example.test', personalMessage: '',
    deliveryMethod: 'email', deliveryDate: '',
  })

  it('draws the new card in every gift card email', () => {
    for (const [html, colour, motif] of [
      [recipient, '#7D2248', 'birthday'],
      [receipt, '#4A1558', 'anniversary'],
      [confirmation, '#1D335B', 'wedding'],
      [admin, '#242029', 'valentines'],
    ] as const) {
      assert.ok(html.includes('class="ds-gc"'))
      assert.ok(html.includes(`background-color: ${colour}`), colour)
      assert.ok(html.includes(`/images/gift-card-email/${motif}-v1.png`), motif)
      assert.ok(html.includes('&#8358;50,000'))
      assert.ok(!/>N50,000|E5C896/.test(html))
      assert.ok(Buffer.byteLength(html) < 60 * 1024, 'well under the Gmail clip limit')
    }
  })

  it('keeps the recipient preheader readable', () => {
    assert.ok(recipient.includes('gifted you \u20A650,000 to enjoy'))
  })
})


describe('main email-card wording is specific to each caller', () => {
  const input = { design: findGiftCardDesignById('royal'), amount: 50000, origin }
  it('restores team badge, labels, occasion and missing-sender fallback', () => {
    const html = renderGiftCardEmailCard({ ...input, variant: 'team' })
    for (const text of ['>Gift Card</p>', '>For:</p>', '>Amount</p>', '>Not specified</p>', '>Not provided</strong>']) {
      assert.ok(html.includes(text), text)
    }
    assert.ok(!html.includes('Gift Value'))
  })
  it('restores buyer labels and occasion without a team/recipient amount label', () => {
    for (const build of [buildGiftCardConfirmationEmailHtml, buildGiftCardPaymentReceiptEmailHtml]) {
      const data = {
        userEmail: 'buyer@example.test', userName: 'Buyer', amount: 50000, recipientName: 'Guest',
        occasion: '', transactionRef: 'DEMO', paymentDate: '23 December 2026',
      }
      const html = build(data)
      assert.ok(html.includes('>Gift Card for</p>'))
      assert.ok(html.includes('>Special Occasion</p>'))
      assert.ok(!html.includes('>Gift Value</p>'))
      assert.ok(!html.includes('>Amount</p>'))
    }
  })
  it('restores recipient badge, amount label and caller-specific fallbacks', () => {
    const html = renderGiftCardEmailCard({ ...input, variant: 'recipient' })
    for (const text of ['>Gift Card</p>', '>For:</p>', '>Gift Value</p>', '>Valued Guest</p>', 'From:', '>Someone Special</strong>']) {
      assert.ok(html.includes(text), text)
    }
    assert.ok(!html.includes('A gift for'))
    assert.ok(!html.includes('Edition gift card'))
  })
})
