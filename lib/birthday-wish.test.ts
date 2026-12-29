import test from 'node:test'
import assert from 'node:assert/strict'
import * as cron from './birthday-cron'
import { load } from '../tests/helpers/route-module'

// 29 December in Lagos, a few hours after the 12:05 AM job.
const today = { year: 2026, month: 12, day: 29, isoDate: '2026-12-29' }

function harness(over: Record<string, unknown> = {}, { delivers = true, visited = false } = {}) {
  const row: Record<string, unknown> = {
    id: 'u1', email: 'bisi@example.com', first_name: 'Bisi', email_verified: true,
    dob: '2001-12-29', last_sent_date: null, bookings_count: 0, ...over,
  }
  const mails: any[] = []
  const sql = async (strings: TemplateStringsArray, ...values: unknown[]) => {
    const text = strings.join('?')
    if (/SELECT/.test(text)) return row.id ? [{ ...row }] : []
    if (/RETURNING id/.test(text)) {
      const [day, , resend] = values
      if (!resend && row.last_sent_date && row.last_sent_date >= day!) return []
      row.last_sent_date = day
      return [{ id: row.id }]
    }
    row.last_sent_date = values[0]
    return []
  }
  const { sendBirthdayWish } = load('lib/birthday-wish.ts', {
    'server-only': {},
    '@/lib/db': { sql },
    '@/lib/email': { sendBirthdayEmail: async (mail: any) => { mails.push(mail); return delivers } },
    '@/lib/recap-history': { hasPastVisit: async () => visited },
    '@/lib/birthday-cron': { ...cron, getLagosDateParts: () => today },
  })
  return { row, mails, send: (options?: object) => sendBirthdayWish('u1', options) }
}

test('someone who joins on their birthday gets the email once, with no recap to open', async () => {
  const { row, mails, send } = harness()
  assert.equal((await send()).status, 'sent')
  assert.equal((await send()).status, 'already_sent')
  assert.equal(mails.length, 1)
  assert.equal(mails[0].includeRecapLink, false)
  assert.equal(row.last_sent_date, '2026-12-29')
})

test('sign-up, the daily job and an admin arriving together still send one email', async () => {
  const { mails, send } = harness()
  await Promise.all([send(), send(), send({ allowBelated: true })])
  assert.equal(mails.length, 1)
})

test('members with a past visit get their recap link', async () => {
  const visited = harness({}, { visited: true })
  await visited.send()
  assert.equal(visited.mails[0].includeRecapLink, true)
})

test('nothing goes out on another day, unless an admin sends a missed one within 30 days', async () => {
  const missed = harness({ dob: '2001-12-20' })
  assert.equal((await missed.send()).status, 'not_birthday')
  assert.equal((await missed.send({ allowBelated: true })).status, 'sent')
  assert.equal(missed.mails[0].belated, true)
  assert.equal(missed.mails[0].includeRecapLink, false)
  assert.equal((await harness({ dob: '2001-03-14' }).send({ allowBelated: true })).status, 'not_birthday')
  assert.equal((await harness({ dob: null }).send({ allowBelated: true })).status, 'not_birthday')
})

test('a failed delivery gives the day back so the next try can still reach them', async () => {
  const down = harness({ last_sent_date: '2025-12-29' }, { delivers: false })
  assert.equal((await down.send()).status, 'failed')
  assert.equal(down.row.last_sent_date, '2025-12-29')
})

test('an admin can send it again, and unconfirmed or missing addresses are skipped', async () => {
  const again = harness({ last_sent_date: '2026-12-29' })
  assert.equal((await again.send({ resend: true })).status, 'sent')
  assert.equal((await harness({ email_verified: false }).send({ verifiedOnly: true })).status, 'no_email')
  assert.equal((await harness({ email: 'pending+x@dermaspaceng.invalid' }).send()).status, 'no_email')
  assert.equal((await harness({ id: null }).send()).status, 'not_found')
})
