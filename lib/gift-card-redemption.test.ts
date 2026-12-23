import test from 'node:test'
import assert from 'node:assert/strict'
import {
  giftCardUseRefusal,
  markGiftCardUsed,
  undoGiftCardUse,
  type GiftCardQuery,
} from './gift-card-redemption'
import {
  buildGiftCardVerificationCode,
  buildGiftCardVerificationCodeIfConfigured,
  evaluateGiftCardRedemptionState,
  verifyGiftCardCodeSignature,
} from './gift-card-verification'
import {
  GIFT_CARD_QR_CID,
  buildGiftCardConfirmationEmailHtml,
  buildGiftCardPaymentReceiptEmailHtml,
  buildGiftCardRequestToAdminEmailHtml,
  buildGiftCardToRecipientEmailHtml,
  prepareGiftCardToRecipientEmail,
} from './email'
import { sendTransactionalEmail, sendViaResend } from './email-transport'

const SECRET_ENV = ['GIFT_CARD_SIGNING_SECRET', 'JWT_SECRET', 'AUTH_PEPPER'] as const
async function withSecret<T>(value: string | null, fn: () => T | Promise<T>): Promise<T> {
  const saved = SECRET_ENV.map((k) => process.env[k])
  for (const k of SECRET_ENV) delete process.env[k]
  if (value) process.env.GIFT_CARD_SIGNING_SECRET = value
  try {
    return await fn()
  } finally {
    SECRET_ENV.forEach((k, i) => (saved[i] === undefined ? delete process.env[k] : (process.env[k] = saved[i])))
  }
}

const recipientData = {
  recipientEmail: 'riley@example.test',
  recipientName: 'Riley Jordan',
  senderName: 'Sam Jordan',
  amount: 50000,
  occasion: 'Birthday',
  designId: 'royal',
  giftCardRef: 'GIFT-DEMO-1042',
}

// ── Redemption states ─────────────────────────────────────────────

test('a used card is "Already used" with date, who and where, and never valid', () => {
  for (const status of ['approved', 'completed']) {
    const used = evaluateGiftCardRedemptionState({
      status,
      paymentStatus: 'paid',
      usedAt: '2026-12-23T15:05:00Z',
      usedByName: 'Jamie Taylor',
      usedLocation: 'Ikoyi',
    })
    assert.equal(used.state, 'used')
    assert.equal(used.isValidForRedemption, false)
    assert.equal(used.headline, 'Already used')
    assert.match(used.summary, /23 Dec 2026/)
    assert.match(used.summary, /16:05 WAT/) // 15:05 UTC is 16:05 in Lagos
    assert.match(used.summary, /Jamie Taylor/)
    assert.match(used.summary, /at Ikoyi/)
  }
  const unnamed = evaluateGiftCardRedemptionState({ status: 'approved', paymentStatus: 'paid', usedAt: '2026-12-23T15:05:00Z' })
  assert.match(unnamed.summary, /by a team member\./)
})

test('unused paid approved card is still valid; cancelled wins over used', () => {
  assert.equal(evaluateGiftCardRedemptionState({ status: 'approved', paymentStatus: 'paid', usedAt: null }).state, 'valid')
  assert.equal(evaluateGiftCardRedemptionState({ status: 'rejected', paymentStatus: 'paid', usedAt: '2026-12-23T15:05:00Z' }).state, 'cancelled')
  assert.equal(evaluateGiftCardRedemptionState({ status: 'processing', paymentStatus: 'paid' }).state, 'pending_activation')
  assert.equal(evaluateGiftCardRedemptionState({ status: 'approved', paymentStatus: 'unpaid' }).state, 'payment_required')
})

// ── Marking: one conditional update ───────────────────────────────

function fakeDb(card: Record<string, unknown> | null) {
  const calls: string[] = []
  const q: GiftCardQuery = async <T,>(text: string, params: unknown[] = []) => {
    calls.push(text)
    if (/^\s*UPDATE gift_card_requests\s+SET used_at = NOW\(\)/.test(text)) {
      const ok =
        card &&
        !card.used_at &&
        String(card.payment_status).toLowerCase() === 'paid' &&
        ['approved', 'completed'].includes(String(card.status).toLowerCase())
      if (ok) Object.assign(card!, { used_at: '2026-12-23T15:05:00Z', used_by: params[1], used_location: params[2] })
      return { rows: (ok ? [{ id: card!.id }] : []) as T[] }
    }
    if (/^\s*WITH prev AS/.test(text)) {
      if (!card?.used_at) return { rows: [] as T[] }
      const prev = { previous_used_at: card.used_at, previous_used_by: card.used_by, previous_used_location: card.used_location }
      Object.assign(card, { used_at: null, used_by: null, used_location: null })
      return { rows: [prev] as T[] }
    }
    return { rows: (card ? [{ ...card, used_by_name: card.used_by ? 'Jamie Taylor' : null }] : []) as T[] }
  }
  return { q, calls }
}

test('mark used: the UPDATE itself requires unused, paid, approved/completed', async () => {
  const { q, calls } = fakeDb({ id: '1042', status: 'approved', payment_status: 'paid', used_at: null })
  const first = await markGiftCardUsed(q, { id: '1042', userId: 'staff-demo', location: 'Ikoyi' })
  assert.equal(first.ok, true)
  assert.equal(first.ok && first.card.used_by_name, 'Jamie Taylor')
  const update = calls[0]
  assert.match(update, /used_at IS NULL/)
  assert.match(update, /payment_status.*= 'paid'/)
  assert.match(update, /IN \('approved', 'completed'\)/)
  assert.match(update, /RETURNING id/)
  // A second tap matches nothing and says why.
  const second = await markGiftCardUsed(q, { id: '1042', userId: 'admin-demo' })
  assert.deepEqual([second.ok, !second.ok && second.reason], [false, 'already_used'])
})

test('mark used refuses unpaid, pending, cancelled and missing cards', async () => {
  for (const card of [
    { id: '1', status: 'approved', payment_status: 'unpaid', used_at: null },
    { id: '2', status: 'processing', payment_status: 'paid', used_at: null },
    { id: '3', status: 'rejected', payment_status: 'paid', used_at: null },
  ]) {
    const r = await markGiftCardUsed(fakeDb(card).q, { id: card.id, userId: 'staff-demo' })
    assert.deepEqual([r.ok, !r.ok && r.reason], [false, 'not_redeemable'], card.id)
  }
  const missing = await markGiftCardUsed(fakeDb(null).q, { id: '9', userId: 'staff-demo' })
  assert.deepEqual([missing.ok, !missing.ok && missing.reason], [false, 'not_found'])
  assert.equal(giftCardUseRefusal('already_used').status, 409)
  assert.equal(giftCardUseRefusal('not_found').status, 404)
})

test('undo clears the use and reports what it was; undo on an unused card is refused', async () => {
  const card = { id: '1042', status: 'approved', payment_status: 'paid', used_at: null as string | null }
  const { q } = fakeDb(card)
  await markGiftCardUsed(q, { id: '1042', userId: 'staff-demo', location: 'Ikoyi' })
  const undo = await undoGiftCardUse(q, { id: '1042' })
  assert.equal(undo.ok, true)
  assert.equal(undo.ok && undo.previous.used_by, 'staff-demo')
  assert.equal(card.used_at, null)
  const again = await undoGiftCardUse(q, { id: '1042' })
  assert.deepEqual([again.ok, !again.ok && again.reason], [false, 'not_used'])
  assert.equal((await markGiftCardUsed(q, { id: '1042', userId: 'staff-demo' })).ok, true)
})

// ── Recipient email: code + inline QR, recipient only ─────────────

test('recipient email carries the signed code as text and the QR as an inline cid image', async () => {
  const code = buildGiftCardVerificationCode(1042, 'email-test-secret')
  const email = await prepareGiftCardToRecipientEmail({ ...recipientData, verificationCode: code })
  assert.ok(email)
  assert.equal(email.to, 'riley@example.test')
  assert.deepEqual(Object.keys(email).sort(), ['attachments', 'html', 'subject', 'to'])
  assert.equal(email.subject, 'Sam Jordan sent you a Dermaspace Gift Card')
  assert.ok(email.html.includes(code))
  assert.ok(email.html.includes(`src="cid:${GIFT_CARD_QR_CID}"`))
  assert.ok(!/src="https?:[^"]*(qr|DSGC)/i.test(email.html), 'QR is never a hosted image')
  assert.ok(!email.html.includes('GIFT-DEMO-1042'), 'payment reference is not presented')
  assert.ok(!/present your gift reference/i.test(email.html))
  assert.equal(email.attachments.length, 1)
  const [qr] = email.attachments
  assert.equal(qr.cid, GIFT_CARD_QR_CID)
  assert.equal(qr.contentType, 'image/png')
  assert.deepEqual([...qr.content.subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47])
  assert.equal(verifyGiftCardCodeSignature(code, 'email-test-secret').validSignature, true)
})

test('without a signing secret the email still sends, with honest wording and no code', async () => {
  await withSecret(null, async () => {
    assert.equal(buildGiftCardVerificationCodeIfConfigured(1042), null)
    const email = await prepareGiftCardToRecipientEmail({ ...recipientData, verificationCode: null })
    assert.ok(email)
    assert.equal(email.attachments.length, 0)
    assert.ok(!/DSGC-/.test(email.html))
    assert.ok(!email.html.includes('cid:'))
    assert.match(email.html, /give your name and this email address/)
    assert.match(email.html, /Order Reference:/)
  })
  await withSecret('configured-secret', () => {
    assert.equal(buildGiftCardVerificationCodeIfConfigured(1042), buildGiftCardVerificationCode(1042, 'configured-secret'))
  })
})

test('no recipient address means no email, never a fallback to the buyer', async () => {
  assert.equal(await prepareGiftCardToRecipientEmail({ ...recipientData, recipientEmail: '' }), null)
})

test('buyer receipt, buyer confirmation and team alert never contain a gift card code', () => {
  const html = [
    buildGiftCardPaymentReceiptEmailHtml({
      userEmail: 'sam@example.test', userName: 'Sam Jordan', amount: 50000, recipientName: 'Riley Jordan',
      occasion: 'Birthday', designName: 'Royal Purple', transactionRef: 'GIFT-DEMO-1042', paymentDate: '23 December 2026',
    }),
    buildGiftCardConfirmationEmailHtml({
      userEmail: 'sam@example.test', userName: 'Sam Jordan', amount: 50000, recipientName: 'Riley Jordan', occasion: 'Birthday', designId: 'royal',
    }),
    buildGiftCardRequestToAdminEmailHtml({
      amount: 50000, design: 'royal', occasion: 'Birthday', font: 'elegant', recipientName: 'Riley Jordan',
      recipientEmail: 'riley@example.test', recipientPhone: '', senderName: 'Sam Jordan', senderEmail: 'sam@example.test',
      personalMessage: '', deliveryMethod: 'email', deliveryDate: '',
    }),
  ]
  for (const h of html) {
    assert.ok(!/DSGC-/.test(h))
    assert.ok(!h.includes('cid:'))
  }
  // The recipient builder adds the code block only when it is given a code.
  assert.ok(!/DSGC-/.test(buildGiftCardToRecipientEmailHtml(recipientData)))
})

// ── Transport: inline images reach both providers ─────────────────

test('attachments are passed to Zepto (SMTP) and Resend with their content id', async () => {
  const attachment = { filename: 'gift-card-qr.png', content: Buffer.from('png'), contentType: 'image/png', cid: GIFT_CARD_QR_CID }
  let zeptoAttachments: unknown
  await sendTransactionalEmail({
    from: 'a@example.test', to: 'riley@example.test', subject: 's', html: 'h', attachments: [attachment],
    providerMode: 'zeptomail', zeptoPassword: 'x',
    sendZepto: async (o) => { zeptoAttachments = o.attachments; return true },
  })
  assert.deepEqual(zeptoAttachments, [attachment])

  let body: Record<string, unknown> = {}
  await sendViaResend({
    apiKey: 'k', from: 'a@example.test', to: 'riley@example.test', subject: 's', html: 'h', attachments: [attachment],
    fetchImpl: (async (_url: string, init: { body: string }) => {
      body = JSON.parse(init.body)
      return new Response('{}', { status: 200 })
    }) as unknown as typeof fetch,
  })
  assert.deepEqual(body.to, ['riley@example.test'])
  assert.equal(body.cc, undefined)
  assert.equal(body.bcc, undefined)
  assert.deepEqual(body.attachments, [
    { filename: 'gift-card-qr.png', content: Buffer.from('png').toString('base64'), content_type: 'image/png', content_id: GIFT_CARD_QR_CID },
  ])
})
