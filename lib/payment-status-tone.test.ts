import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { FAILED_PAYMENT_TONE, PAID_PAYMENT_TONE, paymentStatusTone } from './payment-status-tone'

test('failed/error/overdue outcomes have a solid deep-plum white-text treatment, never the paid pill', () => {
  for (const status of ['failed', 'error', 'overdue', 'declined', 'rejected']) {
    assert.equal(paymentStatusTone(status), FAILED_PAYMENT_TONE)
    assert.notEqual(paymentStatusTone(status), paymentStatusTone('paid'))
    assert.match(paymentStatusTone(status), /bg-derma-900/)
    assert.match(paymentStatusTone(status), /text-white/)
    assert.match(paymentStatusTone(status), /font-semibold/)
  }
  assert.equal(paymentStatusTone('paid'), PAID_PAYMENT_TONE)
})

test('waiting, completed and stopped payment outcomes remain separate without colour names', () => {
  assert.notEqual(paymentStatusTone('pending'), paymentStatusTone('paid'))
  assert.notEqual(paymentStatusTone('pending'), paymentStatusTone('failed'))
  for (const status of ['cancelled', 'refunded']) {
    assert.match(paymentStatusTone(status), /line-through/)
  }
  assert.equal(paymentStatusTone('successful'), paymentStatusTone('paid'))
  assert.equal(paymentStatusTone('unknown'), paymentStatusTone('pending'))
})

test('client booking payments use the same semantic tone function on desktop and phone', () => {
  const source = readFileSync('app/admin/users/[userId]/page.tsx', 'utf8')
  assert.match(source, /paymentStatusTone\(b\.payment_status\)/)
})

test('explicit negative status maps retain a stronger filled treatment', () => {
  for (const path of [
    'components/staff/client-payments-tab.tsx',
    'app/admin/transactions/[id]/page.tsx',
    'app/admin/newsletter/page.tsx',
  ]) {
    const source = readFileSync(path, 'utf8')
    assert.match(source, /failed:\s*'[^']*bg-derma-900[^']*text-white/, path)
  }
})
