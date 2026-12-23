import test from 'node:test'
import assert from 'node:assert/strict'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { GiftCardBackPreview } from './gift-card-preview'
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
