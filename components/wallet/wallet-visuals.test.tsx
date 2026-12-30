import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { BRAND_BUTTERFLY_PATHS } from '@/components/shared/brand-butterfly'
import type { WalletTransactionItem } from '@/lib/wallet-ui'
import { TransactionRowContent, TransactionStatus } from './transaction-visuals'
import { WalletCard } from './wallet-card'

;(globalThis as { React?: typeof React }).React = React

const tx = (over: Partial<WalletTransactionItem>): WalletTransactionItem => ({
  id: 1,
  type: 'credit',
  amount: 10000,
  currency: 'NGN',
  status: 'completed',
  payment_method: 'paystack',
  description: 'Wallet funding via Paystack',
  created_at: '2026-12-30T10:00:00Z',
  ...over,
})
const row = (over: Partial<WalletTransactionItem>) =>
  renderToStaticMarkup(<TransactionRowContent transaction={tx(over)} date="Yesterday" />)

test('the wallet card carries the logo butterfly, the balance and a named hide control', () => {
  const html = renderToStaticMarkup(<WalletCard balance={125000} userName="Ada" />)
  for (const path of BRAND_BUTTERFLY_PATHS) assert.ok(html.includes(path))
  assert.ok(html.includes('₦125,000'))
  assert.ok(html.includes('aria-label="Hide balance"'))
  assert.ok(html.includes('Add money'))
})

test('every status keeps its written label', () => {
  for (const [status, label] of [
    ['completed', 'Completed'],
    ['pending', 'Pending'],
    ['failed', 'Failed'],
    ['cancelled', 'Cancelled'],
  ] as const) {
    assert.ok(renderToStaticMarkup(<TransactionStatus status={status} />).includes(label))
  }
})

test('failed and cancelled money is struck through, money that moved is not', () => {
  assert.ok(row({ status: 'failed' }).includes('line-through'))
  assert.ok(row({ status: 'cancelled' }).includes('line-through'))
  assert.ok(!row({}).includes('line-through'))
  assert.ok(!row({ status: 'pending' }).includes('line-through'))
  assert.ok(row({}).includes('+₦10,000'))
  assert.ok(row({ type: 'refund' }).includes('+₦10,000'))
  assert.ok(row({ type: 'debit' }).includes('−₦10,000'))
})

test('wallet screens use no gradients, raised shadows, sparkle or zap icons', () => {
  for (const file of [
    'components/wallet/wallet-card.tsx',
    'components/wallet/transaction-visuals.tsx',
    'components/wallet/transaction-list.tsx',
    'components/wallet/transaction-detail-sheet.tsx',
    'components/wallet/fund-wallet-modal.tsx',
    'app/dashboard/wallet/page.tsx',
    'app/dashboard/wallet/payment-status/page.tsx',
    'app/dashboard/transactions/transactions-content.tsx',
  ]) {
    const source = readFileSync(file, 'utf8')
    assert.doesNotMatch(source, /gradient|\bshadow-(?!none)|Sparkle|\bZap\b/, file)
  }
})

test('a wallet top-up names its channel once and keeps every word on screen', () => {
  const html = renderToStaticMarkup(
    <TransactionRowContent
      transaction={tx({ type: 'credit', description: 'Wallet funding via Paystack', payment_method: 'paystack' })}
      date="Yesterday"
    />,
  )
  assert.match(html, />Wallet funding</)
  assert.equal(html.match(/Paystack/g)?.length, 1)
  assert.doesNotMatch(html, /truncate|line-clamp/)
})
