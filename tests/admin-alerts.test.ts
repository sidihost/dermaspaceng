import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { load } from './helpers/route-module'

const categoryKeys = ['newUserAlerts', 'complaintAlerts', 'giftCardAlerts', 'consultationAlerts']

test('all new-request entry points use the team alert gate', () => {
  for (const path of [
    'app/api/tickets/route.ts', 'app/api/contact/route.ts', 'app/api/consultation/route.ts',
    'app/api/chat/route.ts', 'app/api/inbound/email/route.ts',
    'app/api/auth/signup/route.ts', 'app/api/auth/google/callback/route.ts',
    'app/api/auth/x/callback/route.ts', 'app/api/auth/microsoft/callback/route.ts',
    'lib/email.ts',
  ]) {
    assert.match(readFileSync(path, 'utf8'), /from ['"](?:@\/lib\/|\.\/)admin-alerts['"]/, path)
  }
})

function preferences(value: unknown, failing = false) {
  return load('lib/admin-alert-preferences.ts', {
    './db': { sql: async () => { if (failing) throw new Error('offline'); return [{ value }] } },
  })
}

test('missing, partial, malformed and failed reads default on without overwriting explicit false', async () => {
  for (const value of [null, undefined, {}, [], 'bad', { giftCardAlerts: false, complaintAlerts: 'false' }]) {
    const prefs = await preferences(value).readAdminNotificationPreferences()
    assert.equal(prefs.emailNotifications, true)
    assert.equal(prefs.complaintAlerts, true)
    assert.equal(prefs.giftCardAlerts, (value as any)?.giftCardAlerts !== false)
  }
  assert.equal((await preferences(null, true).readAdminNotificationPreferences()).newUserAlerts, true)
})

function harness(prefs: any = {}, opts: { bellFail?: boolean; emailFail?: boolean } = {}) {
  const bells: any[] = []
  const emails: any[] = []
  const api = load('lib/admin-alerts.ts', {
    './admin-alert-preferences': { readAdminNotificationPreferences: async () => ({
      emailNotifications: true, ...Object.fromEntries(categoryKeys.map(k => [k, true])), ...prefs,
    }) },
    './notifications': { notifyAdmins: async (n: any) => { bells.push(n); if (opts.bellFail) throw new Error('bell unavailable') } },
    './email': { sendAdminNewRequestNotification: async (n: any) => { emails.push(n); if (opts.emailFail) throw new Error('mail unavailable') } },
  }, { process: { env: {} } })
  return { ...api, bells, emails }
}

for (const category of categoryKeys) {
  test(`${category}: off silences only this category; email off preserves bell and push`, async () => {
    const alert = { category, title: 'Fixture', message: 'Synthetic request', actionUrl: '/admin/complaints' }
    const muted = harness({ [category]: false })
    await muted.notifyAdminAlert(alert)
    assert.equal(muted.bells.length, 0)
    assert.equal(muted.emails.length, 0)
    const noMail = harness({ emailNotifications: false })
    await noMail.notifyAdminAlert(alert)
    assert.equal(noMail.bells.length, 1)
    assert.equal(noMail.bells[0].push, true)
    assert.equal(noMail.emails.length, 0)
    const on = harness()
    await on.notifyAdminAlert(alert)
    assert.equal(on.bells.length, 1)
    assert.equal(on.emails.length, 1)
    for (const other of categoryKeys.filter(k => k !== category)) {
      const independent = harness({ [category]: false })
      await independent.notifyAdminAlert({ ...alert, category: other })
      assert.equal(independent.bells.length, 1)
    }
  })
}

test('email and bell failures are independent; explicit signup push policy and role filter survive', async () => {
  for (const failures of [{ bellFail: true }, { emailFail: true }]) {
    const h = harness({}, failures)
    await h.notifyAdminAlert({ category: 'newUserAlerts', title: 'Fixture', message: 'Test', push: false, roles: ['admin'] })
    assert.equal(h.bells.length, 1)
    assert.equal(h.emails.length, 1)
    assert.equal(h.bells[0].push, false)
    assert.equal(h.bells[0].roles[0], 'admin')
  }
})

test('gift cards use their detailed email once, never the generic email, and email-off keeps the bell', async () => {
  for (const prefs of [{}, { emailNotifications: false }, { giftCardAlerts: false }]) {
    const h = harness(prefs)
    let detailedEmails = 0
    await h.notifyAdminAlert({
      category: 'giftCardAlerts', title: 'Fixture gift card', message: 'Synthetic order',
      sendEmail: async () => { detailedEmails++ },
    })
    assert.equal(detailedEmails, Object.keys(prefs).length ? 0 : 1)
    assert.equal(h.emails.length, 0)
    assert.equal(h.bells.length, 'giftCardAlerts' in prefs ? 0 : 1)
  }
})

test('unrelated paths never use this new-item gate', () => {
  for (const path of [
    'app/api/live-chat/request/route.ts', 'app/api/tickets/[ticketId]/reply/route.ts',
    'app/api/user/consultations/[id]/reply/route.ts',
    'app/api/consultation/track/[token]/reply/route.ts', 'app/api/appeals/route.ts',
  ]) {
    assert.doesNotMatch(readFileSync(path, 'utf8'), /admin-alerts/)
  }
})

const NextResponse = { json: (data: any, opts: any = {}) => ({ data, status: opts.status ?? 200 }) }

test('a persisted ticket alerts once, invalid/failed saves do not alert, and customer confirmation is independent', async () => {
  for (const mode of ['ok', 'invalid', 'save-failed', 'mail-failed']) {
    const events: any[] = []
    const route = load('app/api/tickets/route.ts', {
      'next/server': { NextResponse },
      '@/lib/auth': { getCurrentUser: async () => ({ id: 'fixture-user', email: 'fixture@example.invalid', first_name: 'Test', last_name: 'Client' }) },
      '@/lib/db': { sql: async () => { if (mode === 'save-failed') throw new Error('offline'); events.push('saved'); return [] } },
      '@/lib/email': { sendTicketConfirmation: async () => { events.push('customer'); if (mode === 'mail-failed') throw new Error('mail down'); return true } },
      '@/lib/admin-alerts': { notifyAdminAlert: async (alert: any) => { events.push(alert) } },
    })
    const response = await route.POST({ json: async () => mode === 'invalid' ? {} : { category: 'complaint', subject: 'Fixture', message: 'Synthetic message' } })
    if (mode === 'invalid' || mode === 'save-failed') {
      assert.equal(events.length, 0)
      assert.equal(response.status, mode === 'invalid' ? 400 : 500)
    } else {
      assert.equal(response.status, 200)
      assert.equal(events[0], 'saved')
      assert.equal(events[1].category, 'complaintAlerts')
      assert.equal(events[2], 'customer')
      assert.equal(events.filter(e => typeof e === 'object').length, 1)
    }
  }
})

test('contact fallback creation alerts only after one successful insert, not twice', async () => {
  let inserts = 0
  const alerts: any[] = []
  const route = load('app/api/contact/route.ts', {
    'next/server': { NextResponse },
    '@/lib/db': { sql: async (parts: string[]) => {
      if (parts.join('').includes('INSERT INTO')) { inserts++; if (inserts === 1) throw new Error('table missing') }
      return []
    } },
    '@/lib/email': { sendFormConfirmation: async () => true },
    '@/lib/admin-alerts': { notifyAdminAlert: async (alert: any) => { alerts.push(alert) } },
    '@/lib/api-guard': { requireSameOrigin: () => null, withRateLimit: async () => null, parseJsonBody: async () => ({ ok: true, data: { name: 'Fixture Client', email: 'fixture@example.invalid', message: 'Synthetic contact' } }), honeypotResponse: () => null },
  }, { process: { env: {} } })
  assert.equal((await route.POST({})).status, 200)
  assert.equal(inserts, 2)
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].category, 'complaintAlerts')
})

test('consultation alerts after persistence for registered and anonymous requests, before customer mail', async () => {
  for (const signedIn of [true, false]) {
    const events: any[] = []
    const route = load('app/api/consultation/route.ts', {
      'next/server': { NextResponse },
      '@/lib/consultation-booking': { createConsultation: async () => { events.push('saved') }, validateConsultationSlot: () => ({}), ConsultationSlotError: class extends Error {} },
      '@/lib/email': { sendConsultationConfirmation: async () => { events.push('customer-email'); return true } },
      '@/lib/auth': { getCurrentUser: async () => signedIn ? { id: 'fixture-user' } : null, verifyHCaptcha: async () => true },
      uuid: { v4: () => 'fixture-id' },
      '@/lib/reminders': { scheduleConsultationReminder: async () => {} },
      '@/lib/notifications': { notifyUser: async () => { events.push('customer-bell') } },
      '@/lib/device-info': { getDeviceInfo: async () => null },
      '@/lib/consultation-ai': { generateConsultationAnalysis: async () => null },
      '@/lib/consultation-mode': {
        consultationDateError: () => null, evaluateConsultationCaptchaGate: () => ({ action: 'pass' }),
        buildConsultationPersistencePlan: () => ({ isAnonymous: !signedIn, trackToken: signedIn ? null : 'fixture-token' }),
        buildConsultationEmailAction: () => ({ dashboardUrl: '/dashboard/consultations/fixture-id' }),
      },
      '@/lib/email-url': { resolveEmailOrigin: () => 'https://example.invalid' },
      '@/lib/api-guard': { requireSameOrigin: () => null, withRateLimit: async () => null },
      '@/lib/admin-alerts': { notifyAdminAlert: async (alert: any) => { events.push(alert) } },
    }, { process: { env: {} } })
    const response = await route.POST({ json: async () => ({ firstName: 'Test', lastName: 'Client', email: 'fixture@example.invalid', phone: '00000000000', location: 'vi', date: '2030-01-02', time: '10:00' }) })
    assert.equal(response.status, 200)
    assert.equal(events[0], 'saved')
    assert.equal(events[1].category, 'consultationAlerts')
    assert.equal(events[1].actionUrl, '/admin/consultations/fixture-id')
    assert.equal(events[2], 'customer-email')
    assert.equal(events.includes('customer-bell'), signedIn)
  }
})

test('real email sender obeys category and email switches, escapes content, and leaves security email alone', async () => {
  const require = createRequire(import.meta.url)
  for (const value of [{}, { emailNotifications: false }, { complaintAlerts: false }]) {
    const sent: any[] = []
    const prefs = preferences(value)
    const imports: Record<string, unknown> = {
      './admin-alerts': { notifyAdminAlert: async () => {} },
      './admin-alert-preferences': prefs,
      qrcode: {},
      './email-transport': { sendTransactionalEmail: async (mail: any) => { sent.push(mail); return true } },
    }
    for (const name of ['gift-card-code-helpers', 'gift-card-templates', 'email-senders', 'email-url', 'email-banner', 'email-footer', 'birthday-flyer', 'gift-card-email']) {
      imports[`./${name}`] = require(`../lib/${name}.ts`)
    }
    const api = load('lib/email.ts', imports)
    await api.sendAdminNewRequestNotification({
      adminEmail: 'fixture@example.invalid', requestType: 'complaint',
      customerName: '<img src=x>', customerEmail: 'fixture@example.invalid',
      details: '<script>fixture</script>', actionUrl: '/admin/complaints',
    })
    const enabled = Object.keys(value).length === 0
    assert.equal(sent.length, enabled ? 1 : 0)
    if (enabled) {
      assert.ok(sent[0].html.includes('&lt;img src=x&gt;'))
      assert.ok(sent[0].html.includes('&lt;script&gt;fixture&lt;/script&gt;'))
      assert.ok(!sent[0].html.includes('<script>fixture</script>'))
    }
    await api.sendPasswordResetEmail('fixture@example.invalid', 'Fixture', 'synthetic-token')
    assert.equal(sent.length, enabled ? 2 : 1)
    assert.equal(sent.at(-1).subject, 'Reset Your Password - Dermaspace Security')
  }
})

test('inbound email alerts once for new tickets; duplicate races and existing-ticket replies never use the new-item gate', async () => {
  for (const mode of ['new', 'duplicate', 'reply']) {
    const events: any[] = []
    const route = load('app/api/inbound/email/route.ts', {
      'next/server': { NextResponse },
      '@/lib/db': { sql: async (parts: string[]) => {
        const text = parts.join('')
        if (/WHERE UPPER\(ticket_id\)/.test(text)) return [{ id: 1, ticket_id: 'DS-2030-123456', user_id: 'fixture-user', subject: 'Fixture', name: 'Test Client' }]
        if (/INSERT INTO support_tickets/.test(text)) { events.push('saved'); return mode === 'duplicate' ? [] : [{ ticket_id: 'fixture-ticket' }] }
        return []
      } },
      '@/lib/server-secrets': { timingSafeEqualStrings: () => true },
      '@/lib/email': { sendTicketConfirmation: async () => { events.push('customer'); return true }, sendCustomerReplyAlert: async () => { events.push('reply-email'); return true } },
      '@/lib/admin-alerts': { notifyAdminAlert: async (alert: any) => { events.push(alert) } },
    }, { process: { env: { INBOUND_EMAIL_TOKEN: 'fixture-secret' } } })
    const response = await route.POST({
      nextUrl: new URL('https://example.invalid/api/inbound/email?token=fixture-secret'),
      headers: new Headers(),
      json: async () => ({ from: { address: 'fixture@example.invalid', name: 'Test Client' }, subject: mode === 'reply' ? 'Re: DS-2030-123456' : 'Fixture inbound', text: 'Synthetic test message', message_id: 'synthetic-id' }),
    })
    assert.equal(response.status, 200)
    assert.equal(events.filter(e => typeof e === 'object').length, mode === 'new' ? 1 : 0)
    if (mode === 'new') {
      assert.equal(events[0], 'saved')
      assert.equal(events.at(-1).category, 'complaintAlerts')
    }
    if (mode === 'reply') assert.ok(events.includes('reply-email'))
    if (mode === 'duplicate') assert.equal(response.data.deduped, true)
  }
})

test('gift-card sender keeps its detailed mailbox, passes through the alert gate once and preserves mail failure result', async () => {
  const require = createRequire(import.meta.url)
  const sent: any[] = []
  let gated = 0
  const imports: Record<string, unknown> = {
    './admin-alerts': { notifyAdminAlert: async (alert: any) => { gated++; assert.equal(alert.category, 'giftCardAlerts'); await alert.sendEmail() } },
    './admin-alert-preferences': preferences({}),
    qrcode: {},
    './email-transport': { sendTransactionalEmail: async (mail: any) => { sent.push(mail); return false } },
  }
  for (const name of ['gift-card-code-helpers', 'gift-card-templates', 'email-senders', 'email-url', 'email-banner', 'email-footer', 'birthday-flyer', 'gift-card-email']) {
    imports[`./${name}`] = require(`../lib/${name}.ts`)
  }
  const api = load('lib/email.ts', imports)
  assert.equal(await api.sendGiftCardRequestToAdmin({
    amount: 5000, senderName: 'Fixture Client', senderEmail: 'fixture@example.invalid',
    recipientName: 'Fixture Recipient', occasion: 'birthday', design: 'royal',
  }), false)
  assert.equal(gated, 1)
  assert.equal(sent.length, 1)
  assert.equal(sent[0].to, 'admin@dermaspaceng.com')
})
