import test from 'node:test'
import assert from 'node:assert/strict'
import * as zod from 'zod'
import * as mode from '../lib/consultation-mode'
import * as slots from '../lib/consultation-slots'
import { load } from './helpers/route-module'

const NextResponse = {
  json: (body: unknown, options?: { status?: number; headers?: unknown }) => ({
    body,
    status: options?.status ?? 200,
    headers: options?.headers,
  }),
}
class SlotError extends Error {
  constructor(
    message: string,
    public status = 409,
  ) {
    super(message)
  }
}
const details = {
  firstName: 'Fixture',
  lastName: 'Client',
  email: 'fixture@example.invalid',
  phone: '00000000000',
  location: 'vi',
  date: '2030-01-02',
  time: '14:00',
}
function adminRoute({
  role = 'staff',
  allowed = true,
  account = null as string | null,
  authenticated = true,
  csrf = false,
  conflict = false,
} = {}) {
  const saved: any[] = [],
    mail: any[] = [],
    reminders: any[] = []
  const api = load(
    'app/api/admin/consultations/route.ts',
    {
      zod,
      crypto: {
        randomUUID: () => 'fixture-consultation',
        randomBytes: () => ({ toString: () => 'fixture-private-token' }),
      },
      'next/server': { NextResponse },
      '@/lib/db': {
        sql: async (parts: string[]) =>
          parts.join('').includes('SELECT id FROM users')
            ? account
              ? [{ id: account }]
              : []
            : [],
      },
      '@/lib/auth': {
        requireAdminOrStaff: async () => {
          if (!authenticated || role === 'user') throw new Error('Unauthorized')
          return { id: 'operator', role }
        },
      },
      '@/lib/admin-permissions': {
        getAdminPermissions: () => ({ canSeeConsultations: allowed }),
      },
      '@/lib/api-guard': {
        requireSameOrigin: () =>
          csrf
            ? NextResponse.json({ error: 'Cross-site' }, { status: 403 })
            : null,
      },
      '@/lib/consultation-booking': {
        ConsultationSlotError: SlotError,
        createConsultation: async (row: unknown) => {
          if (conflict) throw new SlotError('Already booked')
          saved.push(row)
        },
      },
      '@/lib/consultation-mode': mode,
      '@/lib/email-url': {
        resolveEmailOrigin: () => 'https://example.invalid',
      },
      '@/lib/email': {
        sendConsultationConfirmation: async (input: unknown) => {
          mail.push(input)
        },
      },
      '@/lib/reminders': {
        cancelConsultationReminder: async () => {},
        scheduleConsultationReminder: async (...args: unknown[]) => {
          reminders.push(args)
        },
      },
    },
    { Error },
  )
  return { api, saved, mail, reminders }
}

test('staff and permitted admins can book for customers with and without accounts, never for themselves', async () => {
  for (const role of ['staff', 'admin'])
    for (const account of [null, 'customer-id']) {
      const { api, saved, mail, reminders } = adminRoute({ role, account })
      const response = await api.POST({
        json: async () => ({ ...details, user_id: 'attacker-controlled' }),
      })
      assert.equal(response.status, 201)
      assert.equal(saved.length, 1)
      assert.equal(saved[0].user_id, account)
      assert.equal(saved[0].is_anonymous, !account)
      assert.equal(
        saved[0].track_token,
        account ? null : 'fixture-private-token',
      )
      assert.equal(mail.length, 1)
      assert.equal(reminders.length, 1)
      assert.ok(account ? mail[0].dashboardUrl : mail[0].trackUrl)
      assert.equal((response.body as any).trackToken, undefined)
    }
})

test('manual booking denies signed-out users, customers, restricted admins and cross-site requests', async () => {
  for (const input of [
    { authenticated: false },
    { role: 'user' },
    { role: 'admin', allowed: false },
    { csrf: true },
  ]) {
    const { api, saved } = adminRoute(input)
    assert.ok(
      [401, 403].includes(
        (await api.POST({ json: async () => details })).status,
      ),
    )
    assert.equal(saved.length, 0)
  }
})

test('manual booking validates customer fields; conflicts send no confirmation or reminder', async () => {
  const bad = adminRoute()
  assert.equal(
    (
      await bad.api.POST({
        json: async () => ({ ...details, email: 'not-an-email' }),
      })
    ).status,
    400,
  )
  assert.equal(bad.saved.length, 0)
  const conflict = adminRoute({ conflict: true })
  assert.equal(
    (await conflict.api.POST({ json: async () => details })).status,
    409,
  )
  assert.equal(conflict.mail.length, 0)
  assert.equal(conflict.reminders.length, 0)
})

test('public availability is uncached, time-only, and fails closed on a database outage', async () => {
  for (const outage of [false, true]) {
    const api = load('app/api/consultation/availability/route.ts', {
      'next/server': { NextResponse },
      '@/lib/consultation-mode': mode,
      '@/lib/consultation-slots': slots,
      '@/lib/consultation-booking': {
        takenConsultationTimes: async () => {
          if (outage) throw new Error('offline')
          return ['14:00']
        },
      },
    })
    const response = await api.GET({
      nextUrl: new URL(
        'https://example.invalid/api/consultation/availability?location=vi&date=2030-01-02',
      ),
    })
    assert.equal(response.status, outage ? 503 : 200)
    assert.equal(response.headers['Cache-Control'], 'no-store')
    if (!outage) {
      assert.equal(
        JSON.stringify(Object.keys(response.body).sort()),
        '["available","taken"]',
      )
      assert.ok(!response.body.available.includes('14:00'))
      assert.ok(response.body.available.includes('15:00'))
    }
    assert.equal(
      (
        await api.GET({
          nextUrl: new URL(
            'https://example.invalid/?location=unknown&date=2030-01-02',
          ),
        })
      ).status,
      400,
    )
  }
})

test('public form conflict returns 409 without success emails, alerts, notifications or reminders', async () => {
  const deliveries: string[] = []
  const api = load(
    'app/api/consultation/route.ts',
    {
      'next/server': { NextResponse },
      uuid: { v4: () => 'fixture-id' },
      '@/lib/consultation-booking': {
        ConsultationSlotError: SlotError,
        validateConsultationSlot: () => ({}),
        createConsultation: async () => {
          throw new SlotError('Already booked')
        },
      },
      '@/lib/auth': { getCurrentUser: async () => ({ id: 'customer' }) },
      '@/lib/api-guard': {
        requireSameOrigin: () => null,
        withRateLimit: async () => null,
      },
      '@/lib/consultation-mode': mode,
      '@/lib/device-info': { getDeviceInfo: async () => null },
      '@/lib/consultation-ai': {
        generateConsultationAnalysis: async () => null,
      },
      '@/lib/email-url': {
        resolveEmailOrigin: () => 'https://example.invalid',
      },
      '@/lib/email': {
        sendConsultationConfirmation: async () => {
          deliveries.push('email')
        },
      },
      '@/lib/admin-alerts': {
        notifyAdminAlert: async () => {
          deliveries.push('alert')
        },
      },
      '@/lib/reminders': {
        scheduleConsultationReminder: async () => {
          deliveries.push('reminder')
        },
      },
      '@/lib/notifications': {
        notifyUser: async () => {
          deliveries.push('bell')
        },
      },
    },
    { process: { env: {} } },
  )
  assert.equal((await api.POST({ json: async () => details })).status, 409)
  assert.equal(deliveries.length, 0)
})
