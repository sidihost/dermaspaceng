import test from 'node:test'
import assert from 'node:assert/strict'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import BookingSection from './booking-section'

;(globalThis as { React?: typeof React }).React = React

test('the homepage presents an explicitly labelled four-step treatment tour, not a consultation form', () => {
  const html = renderToStaticMarkup(<BookingSection />)
  for (const label of ['Treatment booking preview', 'Nothing is reserved.', 'Branch', 'Treatment', 'Date &amp; time', 'Review', 'Try the steps', 'Book an appointment'])
    assert.ok(html.includes(label), label)
  assert.ok(!/<form|<input|<textarea/.test(html))
  assert.ok(!/sparkles|zap|shadow|gradient/i.test(html))
  assert.match(html, /aria-current="step"/)
  assert.match(html, /href="\/booking"/)
})
