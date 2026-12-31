import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sendMailWithRetry } from './smtp-transport'

test('SMTP passes the text alternative to nodemailer without sending a real email', async () => {
  let received: any
  const ok = await sendMailWithRetry({
    password: 'fixture', from: 'info@example.invalid', to: 'fixture@example.invalid',
    subject: 'Birthday fixture', html: '<img />', text: 'Happy birthday. Book a visit.',
    createTransport: () => ({ sendMail: async mail => { received = mail } }),
  })
  assert.equal(ok, true)
  assert.equal(received.text, 'Happy birthday. Book a visit.')
})
