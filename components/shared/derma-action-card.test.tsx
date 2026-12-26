import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { DermaActionCard } from './derma-action-card'
import { buildActionCard } from '@/lib/derma-action-card'

;(globalThis as { React?: typeof React }).React = React

const pay = { toolName: 'fundWallet', result: { success: true, amount: '₦5,000', paymentLink: 'https://checkout.paystack.com/x' } }
const noop = () => {}

test('a top-up card opens Paystack in its own tab and can be turned down', () => {
  const html = renderToStaticMarkup(<DermaActionCard card={buildActionCard(pay)!} onDecline={noop} />)
  assert.match(html, /href="https:\/\/checkout\.paystack\.com\/x"[^>]*target="_blank"[^>]*rel="noopener noreferrer"/)
  assert.match(html, />Not now</)
})

test('a card in an older message cannot act', () => {
  const card = buildActionCard({ toolName: 'logoutUser', result: { success: true, needsConfirmation: true } })!
  const html = renderToStaticMarkup(<DermaActionCard card={card} canAct={false} onDecline={noop} />)
  assert.equal(html.match(/<button/g)?.length, 2)
  assert.equal(html.match(/<button[^>]*disabled=""/g)?.length, 2)
})

test('while working there is nothing left to tap', () => {
  const card = buildActionCard({ toolName: 'cancelBooking', input: { bookingReference: 'DS-1' }, result: {} }, { state: 'working' })!
  const html = renderToStaticMarkup(<DermaActionCard card={card} onDecline={noop} />)
  assert.match(html, /aria-busy="true"/)
  assert.doesNotMatch(html, /<button/)
})
