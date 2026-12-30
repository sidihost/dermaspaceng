import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  CONSENT_COOKIE, CONSENT_MAX_AGE, CONSENT_VERSION, NO_OPTIONAL_CONSENT,
  parseConsent, consentFromCookie, hasReducedConsent, canActivatePlugin,
} from './cookie-consent'

const now = 1_800_000_000_000
const choice = { ...NO_OPTIONAL_CONSENT, analytics: true, version: CONSENT_VERSION, updatedAt: now }
test('valid explicit, timestamped purpose choices round-trip through cookies', () => {
  assert.deepEqual(parseConsent(JSON.stringify(choice), now), choice)
  assert.deepEqual(consentFromCookie(`session_id=fake; ${CONSENT_COOKIE}=${encodeURIComponent(JSON.stringify(choice))}`, now), choice)
})
test('legacy, malformed, missing, expired, future and incomplete choices fail closed', () => {
  for (const value of [null, '', 'accepted', 'dismissed', '{}', '[]', 'null',
    JSON.stringify({ ...choice, version: 0 }),
    JSON.stringify({ ...choice, analytics: 'true' }),
    JSON.stringify({ ...choice, updatedAt: now + 1 }),
    JSON.stringify({ ...choice, updatedAt: now - CONSENT_MAX_AGE * 1000 }),
    JSON.stringify({ ...choice, device: undefined }),
  ]) assert.equal(parseConsent(value, now), null, String(value))
  assert.equal(consentFromCookie('ds_consent=%XX', now), null)
})
test('reject is valid settled consent with no optional permissions', () => {
  const reject = { ...choice, ...NO_OPTIONAL_CONSENT }
  assert.deepEqual(parseConsent(JSON.stringify(reject), now), reject)
})
test('any withdrawn purpose requires unloading previously running code', () => {
  assert.equal(hasReducedConsent(choice, NO_OPTIONAL_CONSENT), true)
  assert.equal(hasReducedConsent(NO_OPTIONAL_CONSENT, choice), false)
  assert.equal(hasReducedConsent({ analytics: false, marketing: true, device: true }, { analytics: true, marketing: true, device: false }), true)
})
test('plugins cannot bypass granular choices', () => {
  const analytics = { ...NO_OPTIONAL_CONSENT, analytics: true }
  const marketing = { ...NO_OPTIONAL_CONSENT, marketing: true }
  for (const slug of ['google-analytics', 'microsoft-clarity']) {
    assert.equal(canActivatePlugin(slug, 'builtin', analytics), true)
    assert.equal(canActivatePlugin(slug, 'builtin', marketing), false)
  }
  for (const slug of ['meta-pixel', 'tiktok-pixel', 'tawk-chat']) {
    assert.equal(canActivatePlugin(slug, 'builtin', marketing), true)
    assert.equal(canActivatePlugin(slug, 'builtin', analytics), false)
  }
  for (const [slug, kind] of [['google-tag-manager', 'builtin'], ['unknown', 'script']]) {
    assert.equal(canActivatePlugin(slug, kind, analytics), false)
    assert.equal(canActivatePlugin(slug, kind, marketing), false)
    assert.equal(canActivatePlugin(slug, kind, { ...analytics, marketing: true }), true)
    assert.equal(canActivatePlugin(slug, kind, NO_OPTIONAL_CONSENT), false)
  }
})
test('root has no unconditional tracker, fingerprint provider, preconnect or no-JS iframe', () => {
  const layout = readFileSync('app/layout.tsx', 'utf8')
  assert.doesNotMatch(layout, /googletagmanager\.com|analytics\.dermaspaceng\.com|<FingerprintClientProvider|<noscript>/)
  assert.match(layout, /<ConsentProvider>/)
  assert.match(layout, /<ConsentScripts \/>/)
})
test('banner gives equal choices, no prechecked options, butterfly and persistent settings', () => {
  const banner = readFileSync('components/shared/cookie-banner.tsx', 'utf8')
  for (const text of ['Reject optional', 'Accept all', 'Choose cookies', 'Save preferences', 'CookieSettingsButton', 'BrandButterfly', 'NO_OPTIONAL_CONSENT', 'ds:']) {
    if (text !== 'ds:') assert.ok(banner.includes(text), text)
  }
  assert.doesNotMatch(banner, /shadow-|gradient|<Cookie\b|defaultChecked/)
  assert.match(readFileSync('components/layout/footer.tsx', 'utf8'), /CookieSettingsButton/)
  const provider = readFileSync('components/shared/consent-provider.tsx', 'utf8')
  assert.match(provider, /ds:cookies-settled/)
  assert.match(provider, /location\.reload\(\)/)
})
test('fingerprint and pageview hook cannot run without their individual purpose', () => {
  const fingerprint = readFileSync('components/fingerprint/fingerprint-verification.tsx', 'utf8')
  assert.ok(fingerprint.indexOf('if (!consent?.device)') < fingerprint.indexOf('return <FingerprintClientProvider>'))
  const tracker = readFileSync('components/shared/page-view-tracker.tsx', 'utf8')
  assert.ok(tracker.indexOf('if (!consent?.analytics)') < tracker.indexOf("fetch('/api/track/pageview'"))
  assert.match(readFileSync('components/shared/plugin-runtime.tsx', 'utf8'), /!canActivatePlugin/)
})

test('the cookie choice describes our own visit counter without naming the software', () => {
  assert.doesNotMatch(readFileSync('components/shared/cookie-banner.tsx', 'utf8'), /umami/i)
  assert.doesNotMatch(readFileSync('app/cookies/page.tsx', 'utf8'), /umami/i)
})
