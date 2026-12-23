import test from 'node:test'
import assert from 'node:assert/strict'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { SystemStatusCard } from './system-status-card'

;(globalThis as { React?: typeof React }).React = React
const inlineArt = 'data:image/webp;base64,AAAA'

test('offline page needs no network: inline artwork, no logo, no remote images', () => {
  const html = renderToStaticMarkup(<SystemStatusCard variant="offline" onRetry={() => {}} artSrc={inlineArt} />)
  assert.match(html, /offline/)
  const sources = [...html.matchAll(/<img[^>]*src="([^"]+)"/g)].map((m) => m[1])
  assert.deepEqual(sources, [inlineArt])
  assert.ok(!/logo|wordmark|Esthetic/i.test(html))
  assert.match(html, /tel:\+2349061836625/)
})

test('system pages keep to flat colour', () => {
  for (const variant of ['offline', 'error'] as const) {
    const html = renderToStaticMarkup(<SystemStatusCard variant={variant} onRetry={() => {}} />)
    assert.ok(!/gradient|shadow/i.test(html), variant)
  }
})


test('connection chips retain main wording without false cached-page claims', () => {
  for (const restored of [false, true]) {
    const html = renderToStaticMarkup(<SystemStatusCard variant="offline" connectionRestored={restored} onRetry={() => {}} />)
    assert.ok(html.includes(restored ? '>Back online</p>' : '>Offline</p>'))
    assert.ok(!html.includes('Available offline'))
    assert.ok(!html.includes('Cached pages'))
    assert.ok(!html.includes("Pages you&#x27;ve already visited"))
  }
})
