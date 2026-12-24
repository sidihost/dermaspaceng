import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

// Load the real route with an explicit, closed import seam. No Next runtime,
// database, SMTP or Paystack connection is created by these tests.
function load(path: string, imports: Record<string, unknown>) {
  const source = readFileSync(path, 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const module = { exports: {} as any }
  runInNewContext(compiled, {
    module, exports: module.exports, URL,
    require(name: string) {
      if (!(name in imports)) throw new Error(`Unexpected import: ${name}`)
      return imports[name]
    },
    console: { log() {}, info() {}, error() {}, warn() {} },
  }, { filename: path })
  return module.exports
}

function harness(type = 'wallet_funding', overrides: Record<string, any> = {}) {
  const tx = {
    id: 1, user_id: 'user-1', amount: 100, type: 'credit',
    status: 'pending', payment_reference: 'REF_1', metadata: { type },
  }
  const calls = { credited: 0, notified: 0, repaired: 0, failed: 0 }
  const deps = {
    getTransactionByReference: async () => tx,
    updateTransactionStatus: async () => true,
    finalizeWalletFunding: async () => {
      if (tx.status === 'completed') return { credited: false, alreadyProcessed: true }
      tx.status = 'completed'
      calls.credited++
      return { credited: true, alreadyProcessed: false }
    },
    finalizeGiftCardPaystackPayment: async () => ({
      finalized: true, alreadyProcessed: false, giftCardRequest: { id: 'gift-1' },
    }),
    ensureGiftCardRowForTransaction: async () => {
      calls.repaired++
      return { request: { id: 'gift-1' }, created: false }
    },
    finalizeMembershipPaystackPayment: async () => ({ activated: true }),
    finalizePendingTransactionFailureOrCancel: async () => {
      if (tx.status !== 'pending') return { transitioned: false }
      tx.status = 'failed'
      calls.failed++
      return { transitioned: true }
    },
    confirmBookingPayment: async () => ({ confirmed: true, bookingId: 'booking-1' }),
    markBookingPaymentFailed: async () => ({ updated: true, bookingId: 'booking-1' }),
    getBookingByReference: async () => ({ id: 'booking-1' }),
    notifyBookingPaymentFailed: async () => { calls.notified++ },
    notifyUser: async () => { calls.notified++ },
    ...overrides,
  }
  const route = load('app/api/webhooks/paystack/route.ts', {
    'next/server': { NextResponse: { json: (body: unknown, init?: { status: number }) => ({
      status: init?.status ?? 200, body,
    }) } },
    '@/lib/paystack': { verifyWebhookSignature: (_payload: string, signature: string) => signature === 'valid', fromKobo: (amount: number) => amount / 100 },
    '@/lib/wallet': deps,
    '@/lib/wallet-funding': deps,
    '@/lib/gift-cards': deps,
    '@/lib/membership-activation': deps,
    '@/lib/transaction-failure-notice': deps,
    '@/lib/booking': deps,
    '@/lib/notifications': deps,
  })
  return {
    tx, deps, calls,
    async post(event = 'charge.success', data: Record<string, any> = {}, signature = 'valid') {
      const payload = JSON.stringify({ event, data: {
        reference: 'REF_1', amount: 10000, currency: 'NGN',
        customer: { email: 'customer@example.invalid' },
        metadata: { type, booking_reference: 'BK_1' }, ...data,
      } })
      return route.POST({ text: async () => payload, headers: { get: () => signature } })
    },
  }
}

const down = async () => { throw new Error('database unavailable') }

for (const type of ['wallet_funding', 'gift_card', 'membership_subscription']) {
  test(`${type}: lookup database failure requests redelivery`, async () => {
    const h = harness(type, { getTransactionByReference: down })
    assert.equal((await h.post()).status, 500)
  })
  const finalizer = {
    wallet_funding: 'finalizeWalletFunding',
    gift_card: 'finalizeGiftCardPaystackPayment',
    membership_subscription: 'finalizeMembershipPaystackPayment',
  }[type]!
  test(`${type}: finalization exception requests redelivery`, async () => {
    assert.equal((await harness(type, { [finalizer]: down }).post()).status, 500)
  })
  test(`${type}: permanent wrong currency and underpayment are acknowledged`, async () => {
    const h = harness(type, { [finalizer]: async () => assert.fail('must not finalize') })
    assert.equal((await h.post('charge.success', { currency: 'USD' })).status, 200)
    assert.equal((await h.post('charge.success', { amount: 5000 })).status, 200)
    assert.equal(h.calls.failed, 1)
  })
  test(`${type}: already completed is acknowledged without another finalization`, async () => {
    const h = harness(type, { [finalizer]: async () => assert.fail('must not finalize twice') })
    h.tx.status = 'completed'
    assert.equal((await h.post()).status, 200)
  })
}

test('wallet: returned credit failure requests redelivery; retry credits only once', async () => {
  const h = harness()
  const credit = h.deps.finalizeWalletFunding
  h.deps.finalizeWalletFunding = async () => ({ credited: false, alreadyProcessed: false, error: 'credit failed' })
  assert.equal((await h.post()).status, 500)
  h.deps.finalizeWalletFunding = credit
  assert.equal((await h.post()).status, 200)
  assert.equal((await h.post()).status, 200)
  assert.equal(h.calls.credited, 1)
})

test('membership: returned wallet_credit_failed requests redelivery', async () => {
  const h = harness('membership_subscription', {
    finalizeMembershipPaystackPayment: async () => ({ activated: false, error: 'wallet_credit_failed' }),
  })
  assert.equal((await h.post()).status, 500)
})

for (const error of ['plan_not_found', 'amount_mismatch']) {
  test(`membership: permanent ${error} is acknowledged`, async () => {
    const h = harness('membership_subscription', {
      finalizeMembershipPaystackPayment: async () => ({ activated: false, error }),
    })
    assert.equal((await h.post()).status, 200)
  })
}

test('membership: concurrent already-processed result is acknowledged', async () => {
  const h = harness('membership_subscription', {
    finalizeMembershipPaystackPayment: async () => ({ activated: false, alreadyProcessed: true }),
  })
  assert.equal((await h.post()).status, 200)
})

test('gift card: completed-row repair failure requests redelivery then repairs without finalizing', async () => {
  const h = harness('gift_card', { ensureGiftCardRowForTransaction: down })
  h.tx.status = 'completed'
  assert.equal((await h.post()).status, 500)
  h.deps.ensureGiftCardRowForTransaction = async () => ({ request: { id: 'repaired' }, created: true })
  assert.equal((await h.post()).status, 200)
})

test('gift card: swallowed row-write failure is repaired or requests redelivery', async () => {
  const h = harness('gift_card', {
    finalizeGiftCardPaystackPayment: async () => ({ finalized: true, alreadyProcessed: false, giftCardRequest: null }),
    ensureGiftCardRowForTransaction: down,
  })
  assert.equal((await h.post()).status, 500)
  h.deps.ensureGiftCardRowForTransaction = async () => ({ request: { id: 'repaired' }, created: true })
  assert.equal((await h.post()).status, 200)
})

test('gift card: a repair returning no row also requests redelivery', async () => {
  const h = harness('gift_card', { ensureGiftCardRowForTransaction: async () => ({ request: null }) })
  h.tx.status = 'completed'
  assert.equal((await h.post()).status, 500)
})

test('booking success: database exception requests redelivery', async () => {
  assert.equal((await harness('booking', { confirmBookingPayment: down }).post()).status, 500)
})

test('booking success: permanent outcomes and already confirmed are acknowledged', async () => {
  for (const result of [{ confirmed: false, bookingId: null }, { confirmed: false, bookingId: 'booking-1' }]) {
    assert.equal((await harness('booking', { confirmBookingPayment: async () => result }).post()).status, 200)
  }
})

test('booking success: wrong currency is acknowledged without confirming', async () => {
  const h = harness('booking', { confirmBookingPayment: async () => assert.fail('must not confirm') })
  assert.equal((await h.post('charge.success', { currency: 'USD' })).status, 200)
})

test('other transaction: a returned status-write failure requests redelivery', async () => {
  const h = harness('other_payment', { updateTransactionStatus: async () => false })
  assert.equal((await h.post()).status, 500)
})

test('failed charge: transaction database failure requests redelivery', async () => {
  assert.equal((await harness('wallet_funding', { finalizePendingTransactionFailureOrCancel: down }).post('charge.failed')).status, 500)
})

test('failed booking: database failure requests redelivery', async () => {
  assert.equal((await harness('booking', { markBookingPaymentFailed: down }).post('charge.failed')).status, 500)
})

test('failed booking: duplicate or paid booking does not notify again', async () => {
  const h = harness('booking', { markBookingPaymentFailed: async () => ({ updated: false, bookingId: 'booking-1' }) })
  assert.equal((await h.post('charge.failed')).status, 200)
  assert.equal(h.calls.notified, 0)
})

test('failed charge: duplicate transaction does not notify again', async () => {
  const h = harness()
  assert.equal((await h.post('charge.failed')).status, 200)
  assert.equal((await h.post('charge.failed')).status, 200)
  assert.equal(h.calls.failed, 1)
  assert.equal(h.calls.notified, 1)
})

for (const type of ['booking', 'wallet_funding']) {
  test(`${type}: failed-charge notification error does not request redelivery`, async () => {
    const h = harness(type, { notifyUser: down, notifyBookingPaymentFailed: down })
    assert.equal((await h.post('charge.failed')).status, 200)
  })
}

for (const event of ['charge.success', 'charge.failed']) {
  test(`${event}: late membership row requests redelivery; unrelated unknown reference is acknowledged`, async () => {
    const h = harness('membership_subscription', { getTransactionByReference: async () => null })
    assert.equal((await h.post(event, { reference: 'MS_123_abc' })).status, 500)
    assert.equal((await h.post(event, { reference: 'other-product' })).status, 200)
    assert.equal((await harness('wallet_funding', { getTransactionByReference: async () => null }).post(event)).status, 200)
  })
}

test('ignored events remain 200 and invalid signatures remain 401', async () => {
  const h = harness('wallet_funding', { getTransactionByReference: down })
  assert.equal((await h.post('unhandled.event')).status, 200)
  assert.equal((await h.post('charge.success', {}, 'invalid')).status, 401)
})

test('booking browser verification only notifies the caller that claimed the failure', async () => {
  for (const updated of [true, false]) {
    let notifications = 0
    const route = load('app/api/bookings/verify/route.ts', {
      'next/server': { NextResponse: { json: (body: unknown) => ({ status: 200, body }) } },
      '@/lib/auth': { getCurrentUser: async () => ({ id: 'user-1' }) },
      '@/lib/paystack': { verifyPayment: async () => ({ status: true, data: { status: 'failed' } }) },
      '@/lib/db': { sql: async () => [{
        id: 'booking-1', user_id: 'user-1', booking_reference: 'BOOKING_1',
        payment_status: 'failed',
      }] },
      '@/lib/booking': {
        markBookingPaymentFailed: async () => ({ updated, bookingId: 'booking-1' }),
        getBookingByReference: async () => ({ id: 'booking-1' }),
      },
      '@/lib/notifications': { notifyBookingPaymentFailed: async () => { notifications++ } },
    })
    assert.equal((await route.GET({ url: 'https://example.invalid/api/bookings/verify?reference=BK_1' })).status, 200)
    assert.equal(notifications, updated ? 1 : 0)
  }
})

function bookingWithFakeSql() {
  const state = { payment_status: 'pending', failed_attempts: 0, beforeUpdate: () => {} }
  const sql = async (parts: TemplateStringsArray) => {
    const text = parts.join('?')
    if (text.includes('SELECT id, status, payment_status')) {
      return [{ id: 'booking-1', status: 'pending', payment_status: state.payment_status }]
    }
    if (text.includes('UPDATE bookings')) {
      state.beforeUpdate()
      // Model the real conditional UPDATE, including two simultaneous readers.
      const where = text.slice(text.indexOf('WHERE'))
      if (where.includes("payment_status NOT IN ('paid', 'failed')") &&
          ['paid', 'failed'].includes(state.payment_status)) return []
      state.payment_status = 'failed'
      state.failed_attempts++
      return [{ id: 'booking-1' }]
    }
    throw new Error(`Unexpected SQL: ${text}`)
  }
  const booking = load('lib/booking.ts', {
    uuid: {}, '@/lib/db': { sql }, '@/lib/services-catalog': {}, '@/lib/services-catalog-db': {},
  })
  return { booking, state }
}

test('booking failure SQL claims once across sequential and concurrent deliveries', async () => {
  const { booking, state } = bookingWithFakeSql()
  const fail = () => booking.markBookingPaymentFailed({
    paymentReference: 'BK_1', reason: 'Declined', source: 'webhook',
  })
  const results = await Promise.all([fail(), fail()])
  assert.equal(results.filter(result => result.updated).length, 1)
  assert.equal((await fail()).updated, false)
  assert.equal(state.failed_attempts, 1)
})

test('booking failure SQL cannot overwrite a success committed after its read', async () => {
  const { booking, state } = bookingWithFakeSql()
  state.beforeUpdate = () => { state.payment_status = 'paid' }
  const result = await booking.markBookingPaymentFailed({
    paymentReference: 'BK_1', reason: 'Declined', source: 'webhook',
  })
  assert.equal(result.updated, false)
  assert.equal(state.payment_status, 'paid')
  assert.equal(state.failed_attempts, 0)
})
