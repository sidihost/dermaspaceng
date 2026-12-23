
import test from 'node:test'
import assert from 'node:assert/strict'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SWRConfig } from 'swr'
import { GiftCardDetailPage } from './gift-card-detail'

;(globalThis as { React?: typeof React }).React = React
const request = {
  id: 1042, amount: 50000, recipient_name: 'Riley', recipient_email: null, recipient_phone: null,
  sender_name: 'Sam', sender_email: null, personal_message: 'Enjoy', status: 'pending',
  created_at: '2026-12-23T10:00:00Z', design: 'royal', design_name: null, occasion: null,
  delivery_method: 'email', delivery_date: null, payment_reference: 'DEMO',
}
test('gift detail preserves admin, staff and buyer wording without a global replacement', () => {
  for (const role of ['admin', 'staff', 'customer'] as const) {
    const url = role === 'customer' ? '/api/gift-cards/1042' : '/api/admin/gift-cards/1042'
    const html = renderToStaticMarkup(<SWRConfig value={{ provider: () => new Map(), fallback: { [url]: { request } }, revalidateOnMount: false }}><GiftCardDetailPage role={role} id="1042" /></SWRConfig>)
    assert.ok(html.includes('Presented To'))
    assert.ok(html.includes('>Amount</span>'))
    assert.ok(!html.includes('A gift for'))
    if (role === 'admin') {
      for (const label of ['Chosen card style', 'Colour &amp; Design', 'Occasion Theme', 'Font Style', 'Palette Hex', '(Aa)', 'Not sent to recipient yet', 'Delivery &amp; Recipient Email', 'Payment &amp; Invoice', 'Verify This Card', 'Back to gift cards', 'N/A']) assert.ok(html.includes(label), label)
      assert.ok(html.includes('&quot;Enjoy&quot;'))
    } else if (role === 'staff') {
      for (const label of ['From (sender)', 'Not sent yet', 'Recipient Email', 'Invoice / Ref', '>Font</dt>', '>Theme</dt>']) assert.ok(html.includes(label), label)
      assert.ok(!html.includes('&quot;Enjoy&quot;'))
    } else {
      for (const label of ['Gift Card Request - ₦50,000', 'Card Style', 'In Review', 'Progress', 'Submitted']) assert.ok(html.includes(label), label)
      assert.ok(!html.includes('Verify This Card'))
      assert.ok(!html.includes('Scan to Verify'))
    }
  }
})
