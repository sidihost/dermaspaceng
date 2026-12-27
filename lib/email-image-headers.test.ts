import assert from 'node:assert/strict'
import test from 'node:test'
import config from '../next.config.mjs'

test('email pictures can be loaded by mail apps', async () => {
  const rules = await config.headers!()
  const policy = (source: string) =>
    rules
      .filter((r: { source: string }) => r.source === '/:path*' || r.source === source)
      .flatMap((r: { headers: { key: string; value: string }[] }) => r.headers)
      .filter((h: { key: string }) => h.key === 'Cross-Origin-Resource-Policy')
      .at(-1)?.value

  assert.equal(policy('/images/:path*'), 'cross-origin')
  assert.equal(policy('/api/email/:path*'), 'cross-origin')
  assert.equal(policy('/:path*'), 'same-site')
})
