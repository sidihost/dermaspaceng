import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { load } from './helpers/route-module'

function harness() {
  const payment = { id: 'recovery-1', user_id: 'user-1', amount: 500, payment_type: 'service',
    item_details: { description: 'Stored purchase' }, email: 'customer@example.invalid',
    recovered: false, transaction_id: null as string | null }
  const state = { debits: 0, amount: 0, repaired: 0, recordFails: false, repairFails: false,
    valid: true, user: { id: 'user-1', email: payment.email }, balance: 2000 }
  const tx = { id: 'tx-1', user_id: 'user-1', amount: 500, payment_method: 'wallet', status: 'completed' }
  const debit = async (_id?: any, amount = 500) => {
    state.debits++; state.amount = amount
    return { success: true, transaction: tx, transactionId: tx.id }
  }
  const giftCards = {
    recordWalletPaidGiftCard: async () => {
      if (state.recordFails) throw new Error('save unavailable')
      return { request: { id: 'gift-1' }, created: true }
    },
    ensureGiftCardRowForTransaction: async () => {
      state.repaired++
      if (state.repairFails) throw new Error('repair unavailable')
      return { request: { id: 'gift-1' }, created: false }
    },
  }
  const wallet = { debitWallet: debit, processWalletPayment: debit,
    getWalletBalance: async () => state.balance, createInvoice: async () => null,
    getOrCreateWalletSettings: async () => ({}), getUserMonthlySpending: async () => 0,
    formatCurrency: () => 'NGN' }
  const imports: Record<string, any> = {
    'node:crypto': { default: crypto },
    'next/server': { NextResponse: { json: (body: any, init?: any) => ({ status: init?.status ?? 200, body }) } },
    '@/lib/auth': { getCurrentUser: async () => state.user },
    '@/lib/wallet': wallet,
    '@/lib/wallet-emails': { sendPaymentConfirmation: async () => {}, sendInvoiceEmail: async () => {}, sendBudgetAlert: async () => {} },
    '@/lib/gift-cards': giftCards,
    '@/lib/paystack': {}, '@/lib/app-url': { getBaseUrl: () => 'https://example.invalid' },
    '@/lib/db': { sql: async (strings: TemplateStringsArray, ...values: any[]) => {
      const text = strings.join('?')
      if (text.includes('SELECT ap.*')) return state.valid && values[0] === 'token' ? [{ ...payment }] : []
      if (text.includes('SELECT balance')) return [{ balance: state.balance }]
      if (text.includes('FROM transactions')) return payment.transaction_id ? [tx] : []
      if (text.includes('UPDATE abandoned_payments')) { payment.recovered = true; return [] }
      throw new Error(text)
    } },
    '@/lib/wallet-recovery': { recoverWalletPayment: async () => {
      if (payment.recovered) return null
      payment.recovered = true; payment.transaction_id = tx.id
      await debit(payment.user_id, payment.amount)
      return tx
    } },
  }
  // Before extraction this loads the original route. After extraction it loads
  // the shared implementation through the same closed dependency seam.
  let recovery: any
  try { recovery = load('lib/payment-recovery.ts', imports) } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    recovery = { recoverPayment: load('app/api/payment/recover/route.ts', imports).POST }
  }
  imports['@/lib/payment-recovery'] = recovery
  const route = load('app/api/wallet/pay/route.ts', imports)
  return { state, payment, directPost: () => recovery.recoverPayment({ json: async () => ({ token: 'token', paymentMethod: 'wallet' }) }), post: (extra: Record<string, unknown> = {}, withToken = true) => route.POST({
    url: 'https://example.invalid/api/wallet/pay',
    json: async () => ({ amount: 500, paymentType: payment.payment_type, itemDetails: { recipientName: 'Recipient', deliveryMethod: 'download' },
      ...(withToken ? { recoveryToken: 'token' } : {}), ...extra }),
  }) }
}

test('wallet/pay recovery token closes the stored link and cannot charge twice', async () => {
  const h = harness()
  const responses = await Promise.all([h.post(), h.post()])
  assert.equal(h.state.debits, 1)
  assert.equal(h.payment.recovered, true)
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409])
})

test('wallet/pay refuses to debit a wallet-funding recovery', async () => {
  const h = harness()
  h.payment.payment_type = 'wallet_funding'
  assert.equal((await h.post()).status, 400)
  assert.equal(h.state.debits, 0)
  assert.equal(h.payment.recovered, false)
})

test('wallet/pay recovery uses stored amount and type instead of request values', async () => {
  const h = harness()
  assert.equal((await h.post({ amount: 1, paymentType: 'wallet_funding', itemDetails: { description: 'Untrusted' } })).status, 200)
  assert.equal(h.state.amount, 500)
})

test('wallet/pay never falls through to an ordinary debit for invalid or expired recovery tokens', async () => {
  const h = harness()
  h.state.valid = false
  assert.equal((await h.post()).status, 404)
  assert.equal(h.state.debits, 0)
})

test('wallet/pay refuses empty and non-string recovery tokens', async () => {
  const h = harness()
  for (const recoveryToken of ['', null, 123]) assert.equal((await h.post({ recoveryToken })).status, 400)
  assert.equal(h.state.debits, 0)
})

test('wallet/pay recovery failure reports paid and pending; retry repairs without charging again', async () => {
  const h = harness()
  h.payment.payment_type = 'gift_card'
  h.state.recordFails = true; h.state.repairFails = true
  const first = await h.post()
  assert.equal(first.status, 202)
  assert.equal(first.body.paid, true)
  assert.equal(first.body.success, false)
  h.state.repairFails = false
  const retry = await h.post()
  assert.equal(retry.status, 409)
  assert.equal(retry.body.paid, true)
  assert.equal(h.state.debits, 1)
})

test('wallet/pay without a recovery token keeps its ordinary payment response', async () => {
  const h = harness()
  const response = await h.post({}, false)
  assert.equal(response.status, 200)
  assert.equal(response.body.success, true)
  assert.equal(response.body.transaction.id, 'tx-1')
  assert.equal(h.payment.recovered, false)
  assert.equal(h.state.debits, 1)
})


test('both recovery endpoints share the same claim and debit', async () => {
  const h = harness()
  const responses = await Promise.all([h.directPost(), h.post()])
  assert.equal(h.state.debits, 1)
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409])
})
