import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { renderPolicyUpdateEmail, type PolicyUpdateEmailInput } from './policy-email'
import { resolveEmailOrigin } from './email-url'

const input: PolicyUpdateEmailInput = {
  firstName: 'Ada',
  version: 'policy-1234',
  effectiveDate: '2027-01-15',
  summary: 'We clarified how account information is used.\nDerma AI terms now explain its limitations.',
  requireAcceptance: true,
}

describe('policy update email', () => {
  it('uses the shared policy banner and a plain-text change summary', () => {
    const html = renderPolicyUpdateEmail(input)
    assert.match(html, /banner-policy\.jpg/)
    assert.match(html, /Hi Ada,/)
    assert.match(html, /15 January 2027/)
    assert.match(html, /is used\.<br \/>Derma AI/)
    assert.match(html, /Review &amp; accept policies/)
    assert.match(html, /accept them when prompted in your Dermaspace account/)
    assert.doesNotMatch(html, /banner-team|unsubscribe|linear-gradient|box-shadow/i)
  })

  it('links all three full policies to the exact encoded version', () => {
    const version = `policy-<>"/?&'`
    const html = renderPolicyUpdateEmail({ ...input, version })
    for (const slug of ['terms', 'privacy', 'derma-ai-terms']) {
      const expected = `${resolveEmailOrigin()}/${slug}?version=${encodeURIComponent(version)}`.replace(/'/g, '&#39;')
      assert.ok(html.includes(`href="${expected}"`))
    }
  })

  it('escapes every user-controlled field, including the fallback date and preheader', () => {
    const attack = `<script>alert("x")</script>&'`
    const html = renderPolicyUpdateEmail({
      ...input, firstName: attack, version: attack, summary: attack, effectiveDate: attack,
    })
    assert.doesNotMatch(html, /<script>|<\/script>/)
    assert.match(html, /&lt;script&gt;alert\(&quot;x&quot;\)&lt;\/script&gt;&amp;&#39;/)
    assert.doesNotMatch(html, /onclick=|javascript:/)
  })

  it('marks draft tests and explains that version links only work after publication', () => {
    const html = renderPolicyUpdateEmail({ ...input, isTest: true })
    assert.match(html, /Draft test/)
    assert.match(html, /policy links become available after publication/)
    assert.doesNotMatch(renderPolicyUpdateEmail(input), /Draft test|links become available after publication/)
  })

  it('loads preview artwork from this deployment while sent mail keeps canonical URLs', () => {
    const html = renderPolicyUpdateEmail(input, { previewOrigin: 'http://localhost:3000' })
    assert.match(html, /src="http:\/\/localhost:3000\/images\/email\/banner-policy\.jpg"/)
    assert.doesNotMatch(html, /<img[^>]+src="https?:\/\/(www\.)?dermaspaceng\.com\//)
    assert.ok(renderPolicyUpdateEmail(input).includes(`src="${resolveEmailOrigin()}/images/email/banner-policy.jpg"`))
  })

  it('clearly distinguishes a notice that does not require acceptance', () => {
    const html = renderPolicyUpdateEmail({ ...input, firstName: '  ', requireAcceptance: false })
    assert.match(html, /Hi there,/)
    assert.match(html, /No action is required/)
    assert.match(html, /Review updated policies/)
    assert.doesNotMatch(html, /Review &amp; accept|accept them when prompted/)
    assert.match(html, /service notice/)
    assert.match(html, /regardless of your marketing preferences/)
  })
})
