import test from 'node:test'
import assert from 'node:assert/strict'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import BookingSection from './booking-section'

// next/image checks remote hosts against next.config, which node:test does not load.
;(process.env as Record<string, string>).NODE_ENV = 'test'
;(globalThis as { React?: typeof React }).React = React

test('the homepage starts a real booking: treatments with prices, then on to choosing a time', () => {
  const html = renderToStaticMarkup(<BookingSection />)
  for (const label of ['What would you like?', 'Choose a day and time', '₦', 'You pay only after you review.'])
    assert.ok(html.includes(label), label)
  assert.match(html, /href="\/booking"/)
  assert.match(html, /name="home-treatment"[^>]*checked=""|checked=""[^>]*name="home-treatment"/)
  // No mock steps, sample times or personal details.
  assert.ok(!/<form|<textarea|type="text"|Just an example|preview/i.test(html))
  assert.ok(!/sparkles|zap|shadow|gradient/i.test(html))
})
