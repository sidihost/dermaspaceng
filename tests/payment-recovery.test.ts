import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/route-module'

function harness(opts: { recordFails?: boolean; repairFails?: boolean; recordNull?: boolean; repairNull?: boolean } = {}) {
  const payment = {
    id: 'recovery-1', user_id: 'user-1', amount: 500, payment_type: 'gift_card',
    email: 'customer@example.invalid', first_name: 'Test', item_details: { recipientName: 'Recipient' },
    recovered: false, transaction_id: null as string | null,
  }
  const tx = { id: 'tx-1', user_id: 'user-1', amount: 500, status: 'completed', payment_method: 'wallet', payment_reference: 'RCV_WALLET_recovery-1' }
  const state = { debits: 0, repairs: 0, recordCalls: 0, balance: 2000, user: { id: 'user-1' } as any, failDebit: false, commitResponseLost: false }
  const debit = () => {
    if (state.failDebit || state.balance < 500) return { success: false, error: 'Insufficient wallet balance' }
    state.debits++; state.balance -= 500
    return { success: true, transaction: tx, transactionId: tx.id }
  }
  const route = load('lib/payment-recovery.ts', {
    'next/server': { NextResponse: { json: (body: any, init?: any) => ({ status: init?.status ?? 200, body }) } },
    '@/lib/db': { sql: async (strings: TemplateStringsArray, ...values: any[]) => {
      const text = strings.join('?')
      if (text.includes('SELECT ap.*')) {
        if (payment.recovered && !values.includes(true)) return []
        return [{ ...payment }]
      }
      if (text.includes('SELECT balance')) return [{ balance: state.balance }]
      if (text.includes('UPDATE abandoned_payments')) { payment.recovered = true; return [] }
      if (text.includes('FROM transactions')) return payment.transaction_id ? [tx] : []
      throw new Error(`Unexpected SQL: ${text}`)
    } },
    '@/lib/auth': { getCurrentUser: async () => state.user },
    '@/lib/wallet-payment-effects': { checkWalletPaymentBudget: async () => ({}), completeWalletPayment: async () => null },
    '@/lib/paystack': {},
    '@/lib/app-url': { getBaseUrl: () => 'https://example.invalid' },
    '@/lib/wallet': { processWalletPayment: async () => debit() },
    '@/lib/wallet-recovery': { recoverWalletPayment: async () => {
      if (payment.recovered) return null
      const result = debit()
      if (!result.success) return null
      payment.recovered = true; payment.transaction_id = tx.id
      if (state.commitResponseLost) throw new Error('response lost after commit')
      return tx
    } },
    '@/lib/gift-cards': {
      recordWalletPaidGiftCard: async () => {
        state.recordCalls++
        if (opts.recordFails) throw new Error('gift card store unavailable')
        return { request: opts.recordNull ? null : { id: 'gift-1' }, created: true }
      },
      ensureGiftCardRowForTransaction: async () => {
        state.repairs++
        if (opts.repairFails) throw new Error('repair unavailable')
        return { request: opts.repairNull ? null : { id: 'gift-1' }, created: true }
      },
    },
  })
  return { state, payment, post: (token = 'token') => route.recoverPayment({ json: async () => ({ token, paymentMethod: 'wallet' }) }) }
}

test('concurrent recovery requests debit only once and the loser gets a non-charging conflict', async () => {
  const h = harness()
  const responses = await Promise.all([h.post(), h.post()])
  assert.equal(h.state.debits, 1)
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409])
  assert.match(responses.find(r => r.status === 409).body.message, /no.*payment.*taken|already.*paid/i)
})

test('gift card save failure uses repair before reporting success', async () => {
  const h = harness({ recordFails: true })
  const response = await h.post()
  assert.equal(h.state.repairs, 1)
  assert.equal(response.status, 200)
  assert.equal(h.state.debits, 1)
})

test('failed gift card repair reports paid and pending, never plain success or a retry payment', async () => {
  const h = harness({ recordFails: true, repairFails: true })
  const response = await h.post()
  assert.equal(response.status, 202)
  assert.equal(response.body.success, false)
  assert.equal(response.body.paid, true)
  assert.equal(response.body.fulfillmentPending, true)
  assert.match(response.body.message, /do not pay again/i)
})

test('null gift card save result is repaired too', async () => {
  const h = harness({ recordNull: true })
  assert.equal((await h.post()).status, 200)
  assert.equal(h.state.repairs, 1)
})

test('failed debit leaves the recovery link usable', async () => {
  const h = harness()
  h.state.failDebit = true
  assert.notEqual((await h.post()).status, 200)
  assert.equal(h.payment.recovered, false)
  assert.equal(h.state.debits, 0)
  h.state.failDebit = false
  assert.equal((await h.post()).status, 200)
  assert.equal(h.state.debits, 1)
})

test('retry after a committed debit repairs a missing gift card without charging again', async () => {
  const h = harness()
  h.payment.recovered = true; h.payment.transaction_id = 'tx-1'
  const response = await h.post()
  assert.equal(response.status, 409)
  assert.equal(response.body.paid, true)
  assert.equal(h.state.repairs, 1)
  assert.equal(h.state.debits, 0)
})

test('recovered link with unavailable repair remains paid and pending without another debit', async () => {
  const h = harness({ repairFails: true })
  h.payment.recovered = true; h.payment.transaction_id = 'tx-1'
  const response = await h.post()
  assert.equal(response.status, 202)
  assert.equal(response.body.paid, true)
  assert.equal(h.state.debits, 0)
})

test('wallet recovery still requires its owner to be signed in', async () => {
  const h = harness()
  h.state.user = null
  assert.equal((await h.post()).status, 401)
  h.state.user = { id: 'other' }
  assert.equal((await h.post()).status, 403)
  assert.equal(h.state.debits, 0)
})


test('a lost commit response gives cautious guidance, then a retry inspects the paid record', async () => {
  const h = harness()
  h.state.commitResponseLost = true
  const response = await h.post()
  assert.equal(response.status, 503)
  assert.match(response.body.error, /could not confirm.*check/i)
  assert.equal(h.state.debits, 1)
  h.state.commitResponseLost = false
  assert.equal((await h.post()).status, 409)
  assert.equal(h.state.repairs, 1)
  assert.equal(h.state.debits, 1)
})

test('null repair result remains paid and pending', async () => {
  const h = harness({ recordFails: true, repairNull: true })
  const response = await h.post()
  assert.equal(response.status, 202)
  assert.equal(response.body.paid, true)
  assert.equal(h.state.debits, 1)
})

test('a legacy recovered link without a transaction never charges again', async () => {
  const h = harness()
  h.payment.recovered = true
  assert.equal((await h.post()).status, 409)
  assert.equal(h.state.debits, 0)
})

test('missing token, invalid amount and insufficient balance cannot debit', async () => {
  const h = harness()
  assert.equal((await h.post('')).status, 400)
  h.payment.amount = 0
  assert.equal((await h.post()).status, 400)
  h.payment.amount = 500
  h.state.balance = 100
  assert.equal((await h.post()).status, 400)
  assert.equal(h.state.debits, 0)
})
