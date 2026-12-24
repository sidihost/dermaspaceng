import test from 'node:test'
import assert from 'node:assert/strict'

process.env.NEXT_PUBLIC_FINGERPRINT_API_KEY = 'test-public-key'
process.env.NEXT_PUBLIC_FINGERPRINT_REGION = 'test-region'
process.env.NEXT_PUBLIC_FINGERPRINT_ENDPOINT = 'https://fingerprint.example.com'

test('fingerprint config comes from the environment', async () => {
  const { FINGERPRINT_CONFIG } = await import('./fingerprint')

  assert.ok(FINGERPRINT_CONFIG)
  assert.equal(FINGERPRINT_CONFIG.apiKey, 'test-public-key')
  assert.equal(FINGERPRINT_CONFIG.region, 'test-region')
})

test('fingerprint sends all agent traffic through the configured endpoint', async () => {
  const { FINGERPRINT_CONFIG } = await import('./fingerprint')

  assert.deepEqual(FINGERPRINT_CONFIG?.endpoints, ['https://fingerprint.example.com'])
})

test('agent script URL matches the configured endpoint bundle path', async () => {
  const { FINGERPRINT_CONFIG } = await import('./fingerprint')

  assert.ok(FINGERPRINT_CONFIG)
  const scriptUrl = `${FINGERPRINT_CONFIG.endpoints[0]}/web/v4/${FINGERPRINT_CONFIG.apiKey}`
  assert.equal(scriptUrl, 'https://fingerprint.example.com/web/v4/test-public-key')
})
