import test from 'node:test'
import assert from 'node:assert/strict'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { GiftCardBackPreview, GiftCardPreview } from './gift-card-preview'
import { findGiftCardDesignById } from '@/lib/gift-card-templates'

;(globalThis as { React?: typeof React }).React = React
const design = findGiftCardDesignById('emerald')
const code = 'DSGC-01042-FBA639AC41'

test('card back uses the chosen card colour and shows the code to the team', () => {
  const html = renderToStaticMarkup(
    <GiftCardBackPreview design={design} verificationCode={code} verificationUrl={`https://example.test/${code}`} />,
  )
  assert.ok(html.includes(`background-color:${design.surfaceHex}`))
  assert.ok(html.includes(code))
  assert.ok(!html.includes('recipient only'))
})

test('card back without a code is private and has no QR', () => {
  const html = renderToStaticMarkup(<GiftCardBackPreview design={design} personalMessage="Enjoy" />)
  assert.match(html, /recipient only/)
  assert.ok(!html.includes('DSGC-'))
  assert.ok(!html.includes('QR'))
})


test('front restores main card labels and edition without a suffix', () => {
  const html = renderToStaticMarkup(<GiftCardPreview design={design} recipientName="Riley" senderName="Sam" amountText="₦50,000" />)
  for (const label of ['Gift Card', 'Presented To', 'Card Value', 'From:', 'Signature Edition']) assert.ok(html.includes(label), label)
  assert.ok(!html.includes('A gift for'))
  assert.ok(!html.includes('Edition gift card'))
})

test('team back restores labels and signature without leaking code to private back', () => {
  const html = renderToStaticMarkup(<GiftCardBackPreview design={design} verificationCode={code} verificationUrl={`https://example.test/${code}`} senderName="Sam" personalMessage="Enjoy" />)
  for (const label of ['Authorized Gift Card', 'Personal Note', 'How to Redeem', 'Scan to Verify', '— Sam', 'Present card at VI or Ikoyi reception.', 'Valid on spa treatments · Never expires.']) assert.ok(html.includes(label), label)
  const privateHtml = renderToStaticMarkup(<GiftCardBackPreview design={design} senderName="Sam" personalMessage="Enjoy" />)
  assert.ok(!privateHtml.includes('Authorized Gift Card'))
  assert.ok(!privateHtml.includes('Scan to Verify'))
  assert.ok(!privateHtml.includes(code))
})
