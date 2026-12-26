import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sendTransactionalEmail, sendViaResend } from '../../lib/email-transport'
const mail = { from: 'Dermaspace <noreply@dermaspaceng.com>', to: 'fixture@dermaspaceng.com', subject: 'Policies', html: '<p>Notice</p>' }
test('keyed SMTP sends use one attempt and cannot fail over to resend', async () => {
  let smtp = 0, resend = 0
  const ok = await sendTransactionalEmail({
    ...mail, idempotencyKey: 'policy/version/person', providerMode: 'auto', zeptoPassword: 'dummy', resendApiKey: 'dummy',
    sendZepto: async opts => { smtp++; assert.equal(opts.maxAttempts, 1); return false },
    sendResend: async () => { resend++; return true },
  })
  assert.equal(ok, false); assert.equal(smtp, 1); assert.equal(resend, 0)
})
test('keyed resend retries preserve the same provider idempotency header', async () => {
  let calls = 0
  assert.equal(await sendViaResend({
    ...mail, apiKey: 'dummy', idempotencyKey: 'policy/version/person', retryDelayMs: 0,
    fetchImpl: async (_url, opts) => {
      calls++
      assert.equal((opts?.headers as Record<string, string>)['Idempotency-Key'], 'policy/version/person')
      return new Response(calls === 1 ? 'temporary' : '{}', { status: calls === 1 ? 503 : 200 })
    },
  }), true)
  assert.equal(calls, 2)
})
