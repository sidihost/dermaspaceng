import test from 'node:test'
import assert from 'node:assert/strict'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ReviewStep } from './review-step'
import { contactIsReady } from './review-details'
import type { WizardLocation } from './types'

;(globalThis as { React?: typeof React }).React = React

type Props = React.ComponentProps<typeof ReviewStep>
const noop = () => {}
const render = (over: Partial<Props> = {}) =>
  renderToStaticMarkup(
    <ReviewStep
      location={{ id: 'ikoyi', name: 'Ikoyi', address: '9 Test Close, Lagos', image_url: '/branch.jpg' } as WizardLocation}
      services={[
        { categoryId: 'f', categoryName: 'Facial Treatments', treatmentId: 'a', treatmentName: 'Signature Facial', duration: 60, priceKobo: 7_000_000 },
        { categoryId: 'm', categoryName: 'Massage', treatmentId: 'b', treatmentName: 'Deep Tissue', variantId: '30', variantLabel: '30 Minute Session', duration: 30, priceKobo: 3_000_000 },
      ]}
      date="2027-01-14"
      time="14:30"
      customerName="Test Customer"
      customerEmail="test@example.com"
      customerPhone="08000000000"
      notes=""
      paymentMethod="paystack"
      voucher={null}
      recurrence="none"
      recurrenceCustom=""
      onCustomerChange={noop}
      onPaymentMethodChange={noop}
      onVoucherChange={noop}
      onRecurrenceChange={noop}
      onRecurrenceCustomChange={noop}
      {...over}
    />,
  )

test('the review shows every booked fact and amount, without a photo', () => {
  const html = render()
  for (const text of ['14:30 to 16:00', 'Thursday 14 January 2027', 'Ikoyi', '9 Test Close, Lagos', 'Signature Facial', '30 Minute Session', '70,000', '30,000', '100,000'])
    assert.ok(html.replace('Thursday, ', 'Thursday ').includes(text), text)
  assert.ok(!/<img|gradient|shadow/i.test(html))
})

test('complete contact details fold into a summary; missing ones ask', () => {
  const summary = render()
  assert.ok(!/type="email"/.test(summary))
  for (const text of ['Test Customer', 'test@example.com', '08000000000', 'Edit contact details'])
    assert.ok(summary.includes(text), text)
  assert.match(render({ customerPhone: '' }), /type="tel"/)
  assert.equal(contactIsReady(' ', 'a@b.co', '08000000000'), false)
  assert.equal(contactIsReady('A', 'a@b', '08000000000'), false)
  assert.equal(contactIsReady('A', 'a@b.co', '0800000'), true)
})

test('a voucher keeps the subtotal, discount and amount due, never below zero', () => {
  const voucher = { voucherId: 'v', code: 'WELCOME20', discountKobo: 2_000_000, type: 'percent' as const, value: 20 }
  const html = render({ voucher })
  for (const text of ['Subtotal', '100,000', 'WELCOME20', '20% off', '20,000', 'Total due', '80,000'])
    assert.ok(html.includes(text), text)
  assert.match(render({ voucher: { ...voucher, discountKobo: 99_000_000 } }), /Total due<\/span><span[^>]*>₦0</)
})

test('a saved note and a repeat choice stay visible', () => {
  const html = render({ notes: 'Nut allergy', recurrence: 'custom', recurrenceCustom: 'Every 3 weeks' })
  assert.match(html, /Nut allergy<\/textarea>/)
  assert.ok(html.includes('value="Every 3 weeks"'))
  assert.ok(html.includes('only be charged for this visit'))
})

test('guests are offered card or bank only', () => {
  const html = render()
  assert.equal(html.match(/type="radio"/g)?.length, 1)
  assert.ok(html.includes('Paystack') && html.includes('at least 12 hours'))
  assert.ok(!html.includes('refunded to your wallet'))
})
