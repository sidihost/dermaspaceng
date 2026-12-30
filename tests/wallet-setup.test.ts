import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { load } from './helpers/route-module'

type Row = Record<string, unknown>

/** A users table row plus one-row-per-user tables, as the UNIQUE(user_id) keys enforce. */
function walletWithRival(rivalWins: boolean) {
  const tables: Record<string, Row[]> = { wallets: [], wallet_settings: [] }
  let inserts = 0
  const query = async (text: string, [userId]: unknown[]) => {
    const table = text.includes('wallet_settings') ? 'wallet_settings' : 'wallets'
    if (!text.includes('INSERT')) {
      return { rows: tables[table].filter((row) => row.user_id === userId) }
    }
    inserts++
    if (rivalWins) tables[table].push({ id: 'rival', user_id: userId, balance: '5000.00' })
    if (tables[table].some((row) => row.user_id === userId)) {
      if (!text.includes('ON CONFLICT (user_id) DO NOTHING')) throw new Error('duplicate key value')
      return { rows: [] }
    }
    const row = { id: 'mine', user_id: userId, balance: '0' }
    tables[table].push(row)
    return { rows: [row] }
  }
  const wallet = load('lib/wallet.ts', {
    'node:crypto': { default: crypto, ...crypto },
    './db': { sql: async () => [], query },
  })
  return { wallet, tables, inserts: () => inserts }
}

test('a first visit creates one wallet and one settings row', async () => {
  const { wallet, tables, inserts } = walletWithRival(false)
  assert.equal((await wallet.getOrCreateWallet('u1')).id, 'mine')
  assert.equal((await wallet.getOrCreateWallet('u1')).id, 'mine')
  assert.equal((await wallet.getOrCreateWalletSettings('u1')).id, 'mine')
  assert.equal(tables.wallets.length, 1)
  assert.equal(inserts(), 2)
})

test('two first visits at once share the same wallet and keep its balance', async () => {
  const { wallet, tables } = walletWithRival(true)
  const created = await wallet.getOrCreateWallet('u1')
  assert.equal(created.id, 'rival')
  assert.equal(created.balance, '5000.00')
  assert.equal((await wallet.getOrCreateWalletSettings('u1')).id, 'rival')
  assert.equal(tables.wallets.length, 1)
})

test('finishing setup twice sends one welcome email', async () => {
  const user = { email: 'ada@example.com', first_name: 'Ada', seen: false }
  const emails: string[] = []
  const sql = async (parts: TemplateStringsArray) => {
    const text = parts.join('?')
    if (text.includes('FROM sessions')) return [{ user_id: 'u1' }]
    assert.match(text, /IS NOT TRUE\s+RETURNING/)
    if (user.seen) return []
    user.seen = true
    return [user]
  }
  const { POST } = load('app/api/wallet/onboarding/route.ts', {
    'next/server': { NextResponse: { json: (body: unknown, init?: { status?: number }) => ({ body, status: init?.status ?? 200 }) } },
    'next/headers': { cookies: async () => ({ get: () => ({ value: 'session' }) }) },
    '@/lib/db': { sql },
    '@/lib/wallet-emails': { sendWalletWelcomeEmail: async ({ email }: { email: string }) => emails.push(email) },
  })
  assert.equal((await POST()).status, 200)
  assert.equal((await POST()).status, 200)
  assert.deepEqual(emails, ['ada@example.com'])
})
