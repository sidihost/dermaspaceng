import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { getCanonicalAppOrigin, isPreviewDeploymentEnv } from './push-origin'
import { getAppUrl } from './passkey'

test('Cloudflare origin works without any Vercel environment variables', () => {
  const env = { NEXT_PUBLIC_SITE_URL: 'https://spa.example.com/path' }
  assert.equal(getCanonicalAppOrigin(env), 'https://spa.example.com')
  assert.equal(isPreviewDeploymentEnv(env), false)
})

test('passkey URL supports SITE_URL without Vercel, and APP_URL still wins', () => {
  const keys = ['NEXT_PUBLIC_APP_URL', 'NEXT_PUBLIC_SITE_URL', 'APP_URL', 'VERCEL_URL', 'VERCEL_PROJECT_PRODUCTION_URL']
  const previous = keys.map(k => process.env[k])
  keys.forEach(k => { delete process.env[k] })
  try {
    process.env.NEXT_PUBLIC_SITE_URL = 'https://spa.example.com/path'
    assert.equal(getAppUrl(), 'https://spa.example.com')
    process.env.NEXT_PUBLIC_APP_URL = 'https://app.example.com'
    assert.equal(getAppUrl(), 'https://app.example.com')
  } finally {
    keys.forEach((k, i) => {
      if (previous[i] === undefined) delete process.env[k]
      else process.env[k] = previous[i]
    })
  }
})

test('adapter keeps Node builds, Workers bindings, and Vercel-only analytics guards', () => {
  const wrangler = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))
  assert.equal(wrangler.name, 'dermaspaceng')
  assert.ok(wrangler.compatibility_flags.includes('nodejs_compat'))
  assert.equal(wrangler.assets.binding, 'ASSETS')
  assert.equal(wrangler.main, '.open-next/worker.js')
  const layout = readFileSync('app/layout.tsx', 'utf8')
  assert.match(layout, /process\.env\.VERCEL && <Analytics/)
  assert.match(layout, /process\.env\.VERCEL && <SpeedInsights/)
  const upload = readFileSync('app/api/chat/upload/route.ts', 'utf8')
  assert.match(upload, /await uploadToR2\(key, file\)/)
  assert.doesNotMatch(upload, /@vercel\/blob/)
})
