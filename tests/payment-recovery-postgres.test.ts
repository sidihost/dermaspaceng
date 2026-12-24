import test from 'node:test'
import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'
import { load } from './helpers/route-module'

const exec = promisify(execFile)
// Opt in with a disposable local database. No production connection is used.
const database = process.env.RECOVERY_TEST_DATABASE_URL

test('wallet recovery atomic statement on PostgreSQL', { skip: !database }, async t => {
  const schema = `recovery_test_${process.pid}_${Date.now()}`
  const psql = async (text: string) => (await exec('psql', [database!, '-X', '-At', '-v', 'ON_ERROR_STOP=1', '-c', text], {
    env: { ...process.env, PGOPTIONS: `-c search_path=${schema}` },
  })).stdout.trim()
  await exec('psql', [database!, '-X', '-v', 'ON_ERROR_STOP=1', '-c', `CREATE SCHEMA ${schema}`])
  try {
    const migration = readFileSync('scripts/001-wallet-system.sql', 'utf8')
    await psql(`CREATE TABLE users (id VARCHAR(36) PRIMARY KEY, email TEXT, first_name TEXT);
      ${migration.slice(migration.indexOf('CREATE TABLE IF NOT EXISTS wallets'), migration.indexOf('-- 4. Invoices'))}`)
    const module = { exports: {} as any }
    runInNewContext(ts.transpileModule(readFileSync('lib/wallet-recovery.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    }).outputText, {
      module, exports: module.exports,
      require(name: string) {
        assert.equal(name, './db')
        return { query: async (text: string, params: unknown[]) => {
          const sql = text.replace(/\$(\d+)/g, (_match, index) => `'${String(params[Number(index) - 1]).replaceAll("'", "''")}'`)
          const output = await psql(sql)
          return { rows: output ? [{ raw: output }] : [] }
        } }
      },
    })
    const recover = () => module.exports.recoverWalletPayment('token-1', 'user-1')
    const reset = async (balance = 2000) => {
      await psql(`TRUNCATE abandoned_payments, transactions, wallets, users CASCADE;
        INSERT INTO users (id, email, first_name) VALUES ('user-1', 'test@example.invalid', 'Test');
        INSERT INTO wallets (id, user_id, balance) VALUES ('wallet-1', 'user-1', ${balance});
        INSERT INTO abandoned_payments (id, user_id, payment_type, item_details, amount, recovery_token, expires_at)
        VALUES ('recovery-1', 'user-1', 'gift_card', '{"recipientName":"Recipient","type":"untrusted"}', 500, 'token-1', NOW() + INTERVAL '1 hour');`)
    }
    const snapshot = async () => JSON.parse(await psql(`SELECT json_build_object(
      'balance', (SELECT balance FROM wallets LIMIT 1),
      'transactions', (SELECT COUNT(*) FROM transactions),
      'recovered', (SELECT recovered FROM abandoned_payments LIMIT 1),
      'linked', (SELECT COUNT(*) FROM abandoned_payments ap JOIN transactions tx ON tx.id = ap.transaction_id),
      'type', (SELECT metadata->>'type' FROM transactions LIMIT 1))`))

    await t.test('20 simultaneous calls: one debit, one ledger row, one linked claim', async () => {
      await reset()
      const results = await Promise.all(Array.from({ length: 20 }, recover))
      assert.equal(results.filter(Boolean).length, 1)
      assert.deepEqual(await snapshot(), { balance: 1500, transactions: 1, recovered: true, linked: 1, type: 'gift_card' })
    })
    await t.test('insufficient balance does not claim, and a funded retry succeeds', async () => {
      await reset(100)
      assert.equal(await recover(), null)
      assert.deepEqual(await snapshot(), { balance: 100, transactions: 0, recovered: false, linked: 0, type: null })
      await psql('UPDATE wallets SET balance = 1000')
      assert.ok(await recover())
      assert.equal((await snapshot()).balance, 500)
    })
    await t.test('ledger insert error rolls back the debit and claim', async () => {
      await reset()
      await psql(`ALTER TABLE transactions ADD CONSTRAINT fail_insert CHECK (amount < 0)`)
      await assert.rejects(recover)
      assert.deepEqual(await snapshot(), { balance: 2000, transactions: 0, recovered: false, linked: 0, type: null })
      await psql('ALTER TABLE transactions DROP CONSTRAINT fail_insert')
      assert.ok(await recover())
    })
    await t.test('claim update error rolls back the debit and ledger row', async () => {
      await reset()
      await psql('ALTER TABLE abandoned_payments ADD CONSTRAINT fail_claim CHECK (recovered = false)')
      await assert.rejects(recover)
      assert.deepEqual(await snapshot(), { balance: 2000, transactions: 0, recovered: false, linked: 0, type: null })
      await psql('ALTER TABLE abandoned_payments DROP CONSTRAINT fail_claim')
      assert.ok(await recover())
    })
    await t.test('lost response retry cannot debit the committed recovery again', async () => {
      await reset()
      await recover()
      assert.equal(await recover(), null)
      assert.deepEqual(await snapshot(), { balance: 1500, transactions: 1, recovered: true, linked: 1, type: 'gift_card' })
    })
    await t.test('wallet funding cannot be debited even through the atomic helper', async () => {
      await reset()
      await psql("UPDATE abandoned_payments SET payment_type = 'wallet_funding'")
      assert.equal(await recover(), null)
      assert.deepEqual(await snapshot(), { balance: 2000, transactions: 0, recovered: false, linked: 0, type: null })
    })
    await t.test('recovered flag closes the public recovery GET and excludes reminder candidates', async () => {
      await reset()
      await psql("UPDATE abandoned_payments SET created_at = NOW() - INTERVAL '1 hour'")
      let sent = 0
      const sql = async (strings: TemplateStringsArray, ...values: unknown[]) => {
        const text = strings.reduce((out, part, i) => out + part + (i < values.length
          ? "'" + String(values[i]).replaceAll("'", "''") + "'" : ''), '')
        if (text.trim().startsWith('SELECT')) {
          const rows = await psql(`SELECT row_to_json(result) FROM (${text}) result`)
          return rows ? rows.split('\n').map(row => JSON.parse(row)) : []
        }
        await psql(text)
        return []
      }
      const imports = {
        'next/server': { NextResponse: { json: (body: any, init?: any) => ({ status: init?.status ?? 200, body }) } },
        '@/lib/db': { sql }, '@/lib/auth': { getCurrentUser: async () => ({ id: 'user-1' }) },
        '@/lib/wallet-emails': { sendAbandonedPaymentReminder: async () => { sent++ } },
        '@/lib/qstash': { verifyQStash: async () => true },
        '@/lib/cron-auth': { authorizeCronManualGet: async () => true },
      }
      const getRoute = load('app/api/payments/recover/route.ts', imports)
      const cron = load('app/api/cron/abandoned-payments/route.ts', imports, { process: { env: { NEXT_PUBLIC_APP_URL: 'https://example.invalid' } } })
      const request = { url: 'https://example.invalid/api/payments/recover?token=token-1', text: async () => '' }
      assert.equal((await getRoute.GET(request)).status, 200)
      assert.equal((await cron.POST(request)).body.candidates, 1)
      assert.equal(sent, 1)
      await recover()
      // Ensure reminder timing/count cannot hide a broken closure condition.
      await psql('UPDATE abandoned_payments SET reminder_sent_at = NULL, reminder_count = 0')
      const closed = await getRoute.GET(request)
      assert.equal(closed.status, 400)
      assert.equal(closed.body.status, 'completed')
      assert.equal((await cron.POST(request)).body.candidates, 0)
      assert.equal(sent, 1)
    })
    await t.test('expired link and wrong owner cannot claim or debit', async () => {
      await reset()
      assert.equal(await module.exports.recoverWalletPayment('token-1', 'other-user'), null)
      await psql("UPDATE abandoned_payments SET expires_at = NOW() - INTERVAL '1 hour'")
      assert.equal(await recover(), null)
      assert.deepEqual(await snapshot(), { balance: 2000, transactions: 0, recovered: false, linked: 0, type: null })
    })
  } finally {
    await exec('psql', [database!, '-X', '-v', 'ON_ERROR_STOP=1', '-c', `DROP SCHEMA ${schema} CASCADE`])
  }
})
