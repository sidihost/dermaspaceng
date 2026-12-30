import test from 'node:test'
import assert from 'node:assert/strict'
import { load } from './helpers/route-module'

async function confirmEmail(emailVerified: boolean) {
  const user = { id: 'u1', email: 'bisi@example.com', first_name: 'Bisi', role: 'user', email_verified: emailVerified }
  const later: Array<() => unknown> = []
  const wished: string[] = []
  const { POST } = load('app/api/auth/verify-email/route.ts', {
    'next/server': {
      NextResponse: { json: (body: any, init: any = {}) => ({ body, status: init.status ?? 200, cookies: { set() {} } }) },
      after: (task: () => unknown) => { later.push(task) },
    },
    'next/headers': { headers: async () => new Headers() },
    '@/lib/db': { sql: async (strings: TemplateStringsArray) => (/SELECT/.test(strings.join('')) ? [user] : []) },
    '@/lib/email': { sendWelcomeEmail: async () => true },
    '@/lib/birthday-wish': { sendBirthdayWish: async (id: string) => { wished.push(id); return { status: 'sent' } } },
    '@/lib/signup-otp': { verifyOtp: async () => ({ ok: true }) },
    '@/lib/auth': { createSession: async () => 'session' },
    '@/lib/auth-audit': { appendAuditEvent: async () => {} },
    '@/lib/auth-cache-cookie': { applyAuthUidCookie() {} },
    '@/lib/cookie-options': { getAuthCookieOptions: () => ({}) },
    '@/lib/stats-cache': { invalidateAfterSignup: async () => {} },
    '@/lib/redis': { invalidateUserMe: async () => {} },
    '@/lib/auth-onboarding': { shouldRequireProfileCompletion: () => false },
    '@/lib/geolocation': { extractClientIpFromHeaders: () => null },
    '@/lib/signup-journey': { recordSignupJourneyEvent: async () => {} },
  })
  const response = await POST({
    headers: new Headers(),
    json: async () => ({ email: user.email, code: '123456' }),
  })
  for (const task of later) await task()
  return { response, wished }
}

test('confirming a new account checks for a birthday today, once', async () => {
  const first = await confirmEmail(false)
  assert.equal(first.response.body.success, true)
  assert.deepEqual(first.wished, ['u1'])
  assert.deepEqual((await confirmEmail(true)).wished, [])
})
