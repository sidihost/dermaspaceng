import test from 'node:test'
import assert from 'node:assert/strict'

process.env.NEXT_PUBLIC_FINGERPRINT_API_KEY = 'test-public-key'
process.env.NEXT_PUBLIC_FINGERPRINT_REGION = 'eu'
process.env.NEXT_PUBLIC_FINGERPRINT_ENDPOINT = 'https://metr.dermaspaceng.com'

test('fingerprint config comes from the environment', async () => {
  const { FINGERPRINT_CONFIG } = await import('./fingerprint')

  assert.ok(FINGERPRINT_CONFIG)
  assert.equal(FINGERPRINT_CONFIG.apiKey, 'test-public-key')
  assert.equal(FINGERPRINT_CONFIG.region, 'eu')
})

test('fingerprint sends all agent traffic through the custom subdomain', async () => {
  const { FINGERPRINT_CONFIG, FINGERPRINT_ENDPOINT } = await import('./fingerprint')

  assert.deepEqual(FINGERPRINT_CONFIG?.endpoints, ['https://metr.dermaspaceng.com'])
  assert.equal(FINGERPRINT_ENDPOINT, 'https://metr.dermaspaceng.com')

  const endpointHost = new URL(FINGERPRINT_ENDPOINT).hostname
  assert.ok(endpointHost.endsWith('.dermaspaceng.com'))
})

test('agent script URL matches the custom subdomain bundle path', async () => {
  const { FINGERPRINT_SCRIPT_URL } = await import('./fingerprint')

  assert.equal(
    FINGERPRINT_SCRIPT_URL,
    'https://metr.dermaspaceng.com/web/v4/test-public-key',
  )
})
