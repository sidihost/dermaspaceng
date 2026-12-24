import test from 'node:test'
import assert from 'node:assert/strict'
import * as jsxRuntime from 'react/jsx-runtime'
import { load } from './helpers/route-module'

function harness(type = 'gift_card', response: Record<string, unknown> = { success: true }) {
  const payment = { payment_type: type, amount: 500, item_details: {}, expires_at: '2099-01-01' }
  const states: any[] = [payment, { balance: 2000 }, false, null, false, null, 'wallet']
  const pushed: string[] = []
  const requests: any[] = []
  let stateIndex = 0
  let fetchFails = false
  const component = load('app/continue-payment/page.tsx', {
    'react/jsx-runtime': jsxRuntime,
    react: {
      useEffect() {}, Suspense: 'section',
      useState() {
        const index = stateIndex++
        return [states[index], (value: any) => { states[index] = value }]
      },
    },
    'next/navigation': { useSearchParams: () => new URLSearchParams('token=fixture'), useRouter: () => ({ push: (path: string) => pushed.push(path) }) },
    'next/link': { default: 'a' },
    '@/components/layout/header': { default: 'header' },
    '@/components/layout/footer': { default: 'footer' },
    '@/components/ui/button': { Button: 'button' },
    'lucide-react': Object.fromEntries(['ShoppingBag', 'Gift', 'Calendar', 'Clock', 'ArrowRight', 'CheckCircle', 'AlertCircle', 'Loader2', 'Wallet', 'CreditCard'].map(name => [name, 'span'])),
  }, {
    URLSearchParams,
    fetch: async (_url: string, opts: any) => {
      if (fetchFails) throw new Error('connection lost')
      requests.push(JSON.parse(opts.body))
      return { ok: true, json: async () => response }
    },
  })
  const render = () => {
    stateIndex = 0
    return component.default().props.children.type()
  }
  const elements = (node: any): any[] => !node || typeof node !== 'object' ? []
    : [node, ...[node.props?.children].flat(Infinity).flatMap(elements)]
  const text = (node: any): string => typeof node === 'string' || typeof node === 'number' ? String(node) : !node || typeof node !== 'object' ? '' : [node.props?.children].flat(Infinity).map(text).join(' ')
  const button = (label: string) => elements(render()).find(el => el.type === 'button' && text(el).includes(label))
  return { states, pushed, requests, render, elements, text, button, disconnect: () => { fetchFails = true } }
}

test('wallet funding recovery hides the wallet option but keeps Paystack', () => {
  const h = harness('wallet_funding')
  assert.equal(h.button('Wallet Balance'), undefined)
  assert.ok(h.button('Pay with Paystack'))
})

test('ordinary recovery still offers the wallet option', () => {
  assert.ok(harness('gift_card').button('Wallet Balance'))
})

test('paid-pending response shows payment received, not success navigation or another payment button', async () => {
  const h = harness('gift_card', { success: false, paid: true, fulfillmentPending: true, transactionId: 'tx-1', message: 'Payment taken. Do not pay again.' })
  await h.button('Continue to Payment').props.onClick()
  assert.deepEqual(h.pushed, [])
  assert.match(h.text(h.render()), /Payment received.*Do not pay again/)
  assert.equal(h.button('Continue to Payment'), undefined)
  assert.ok(h.button('Check gift card status'))
  assert.equal(h.requests[0].recoveryToken, 'fixture')
})

test('already-paid response removes payment controls and offers transaction history', async () => {
  const h = harness('gift_card', { success: false, paid: true, message: 'Already paid. Do not pay again.' })
  await h.button('Continue to Payment').props.onClick()
  assert.equal(h.button('Continue to Payment'), undefined)
  assert.equal(h.button('Check gift card status'), undefined)
  assert.match(h.text(h.render()), /Already paid/)
  assert.deepEqual(h.pushed, [])
})

test('only a completed successful wallet response navigates to success', async () => {
  const h = harness()
  await h.button('Continue to Payment').props.onClick()
  assert.deepEqual(h.pushed, ['/payment-success?type=gift_card'])
})

test('an unconfirmed wallet response does not invite a second payment', async () => {
  const h = harness()
  h.disconnect()
  await h.button('Continue to Payment').props.onClick()
  assert.match(h.text(h.render()), /Check your transaction history before making another payment/)
  assert.equal(h.button('Continue to Payment'), undefined)
})
