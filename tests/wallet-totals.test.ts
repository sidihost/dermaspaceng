import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFileSync } from 'node:fs'
import { load } from './helpers/route-module'

const exec = promisify(execFile)
// Opt in with a disposable local database. No production connection is used.
const database = process.env.RECOVERY_TEST_DATABASE_URL

type Query = (text: string, params: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>
const walletModule = (query: Query) =>
  load('lib/wallet.ts', { 'node:crypto': { default: crypto, ...crypto }, './db': { sql: async () => [], query } })
const plain = (value: unknown) => JSON.parse(JSON.stringify(value))

test('the budget month starts at midnight on the 1st in Lagos', () => {
  const { getLagosMonthStart } = walletModule(async () => ({ rows: [] }))
  const start = (now: string) => getLagosMonthStart(new Date(now)).toISOString()
  assert.equal(start('2026-12-30T13:00:00Z'), '2026-11-30T23:00:00.000Z')
  assert.equal(start('2026-11-30T22:59:59Z'), '2026-10-31T23:00:00.000Z')
  // Already the 1st in Lagos while UTC is still on the last day.
  assert.equal(start('2026-11-30T23:00:00Z'), '2026-11-30T23:00:00.000Z')
  assert.equal(start('2026-12-31T23:30:00Z'), '2026-12-31T23:00:00.000Z')
})

test('the wallet page and the server budget check read the same monthly figure', async () => {
  const totals = { money_in: '260000.00', money_in_count: '12', spent: '185000.50', spent_count: '14', spent_this_month: '30000.00' }
  const calls: { text: string; params: unknown[] }[] = []
  const wallet = walletModule(async (text, params) => {
    calls.push({ text, params })
    return { rows: [totals] }
  })
  const user = { id: 'ada' }
  const response = { NextResponse: { json: (body: unknown) => body } }
  const stub = {
    ...wallet,
    getOrCreateWallet: async () => ({ id: 'w', balance: '5000', currency: 'NGN' }),
    // The latest rows add up to far less than the full history.
    getUserTransactions: async () => [{ id: 't', type: 'debit', status: 'completed', amount: '100.00', currency: 'NGN', created_at: '2026-12-30T10:00:00Z' }],
    getOrCreateWalletSettings: async () => ({ monthly_budget: '75000.00', budget_alert_threshold: 80, email_notifications: true }),
  }
  const imports = { 'next/server': response, '@/lib/auth': { getCurrentUser: async () => user }, '@/lib/wallet': stub }
  const expected = { moneyIn: 260000, moneyInCount: 12, spent: 185000.5, spentCount: 14, spentThisMonth: 30000 }

  const page = await load('app/api/wallet/route.ts', imports).GET({})
  assert.deepEqual(plain(page.totals), expected)

  const history = load('app/api/wallet/transactions/route.ts', imports)
  const get = (search: string) => history.GET({ nextUrl: new URL(`https://example.invalid/?${search}`) })
  assert.deepEqual(plain((await get('limit=200&totals=1')).totals), expected)
  assert.equal((await get('offset=10')).totals, undefined)

  const { checkWalletPaymentBudget } = load('lib/wallet-payment-effects.ts', { '@/lib/wallet': stub, '@/lib/wallet-emails': {} })
  assert.equal((await checkWalletPaymentBudget('ada', 50000)).error.currentSpending, 30000)
  assert.equal((await checkWalletPaymentBudget('ada', 30000)).alert.spent, 60000)
  assert.ok(calls.every(({ text }) => text === calls[0].text))
})

test('wallet totals on PostgreSQL', { skip: !database }, async (t) => {
  const migration = readFileSync('scripts/001-wallet-system.sql', 'utf8')
  const create = migration.slice(
    migration.indexOf('CREATE TABLE IF NOT EXISTS transactions'),
    migration.indexOf('-- 3. Abandoned'),
  ).replace(/ REFERENCES \w+\(id\)/g, '')
  for (const [index, type] of ['TIMESTAMP', 'TIMESTAMPTZ'].entries()) {
    await t.test(`created_at as ${type}`, async () => {
      const schema = `totals_test_${process.pid}_${Date.now()}_${index}`
      const psql = async (text: string) => (await exec('psql', [database!, '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', text], {
        env: { ...process.env, PGOPTIONS: `-c search_path=${schema} -c timezone=UTC` },
      })).stdout.trim()
      await exec('psql', [database!, '-X', '-v', 'ON_ERROR_STOP=1', '-c', `CREATE SCHEMA ${schema}`])
      try {
        await psql(create.replace(/created_at TIMESTAMP/, `created_at ${type}`))
        const rows: [string, string, string, number, string][] = [
          ['ada', 'debit', 'completed', 1000, '2026-11-30 22:59:59'], // November in Lagos
          ['ada', 'debit', 'completed', 2000, '2026-11-30 23:00:00'], // December in Lagos, November in UTC
          ['ada', 'debit', 'completed', 4000, '2026-12-15 12:00:00'],
          ['ada', 'debit', 'failed', 8000, '2026-12-15 12:00:00'],
          ['ada', 'debit', 'pending', 16000, '2026-12-15 12:00:00'],
          ['ada', 'credit', 'completed', 50000, '2026-01-10 12:00:00'],
          ['ada', 'credit', 'cancelled', 70000, '2026-12-10 12:00:00'],
          ['ada', 'refund', 'completed', 500, '2026-12-16 12:00:00'],
          ['bola', 'debit', 'completed', 900000, '2026-12-15 12:00:00'],
        ]
        // Older than any page of recent transactions.
        for (let i = 0; i < 250; i++) rows.push(['ada', 'debit', 'completed', 10, '2026-03-01 12:00:00'])
        await psql(`INSERT INTO transactions (reference, user_id, type, status, amount, created_at) VALUES ${
          rows.map(([user, kind, status, amount, at], i) => `('r${i}', '${user}', '${kind}', '${status}', ${amount}, '${at}')`).join(',')}`)
        const { getUserWalletTotals } = walletModule(async (text, params) => {
          const statement = text.replace(/\$(\d+)/g, (_match, n) => `'${params[Number(n) - 1]}'`)
          return { rows: [JSON.parse(await psql(`SELECT row_to_json(q) FROM (${statement}) q`))] }
        })
        assert.deepEqual(plain(await getUserWalletTotals('ada', new Date('2026-12-30T13:00:00Z'))), {
          moneyIn: 50500, moneyInCount: 2, spent: 9500, spentCount: 253, spentThisMonth: 6000,
        })
        assert.deepEqual(plain(await getUserWalletTotals('nobody')), {
          moneyIn: 0, moneyInCount: 0, spent: 0, spentCount: 0, spentThisMonth: 0,
        })
      } finally {
        await exec('psql', [database!, '-X', '-c', `DROP SCHEMA ${schema} CASCADE`])
      }
    })
  }
})
