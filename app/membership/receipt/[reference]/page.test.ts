import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const page = readFileSync(new URL('./page.tsx', import.meta.url), 'utf8')
const walletSchema = readFileSync(
  new URL('../../../../scripts/001-wallet-system.sql', import.meta.url),
  'utf8',
)
const membershipSchema = readFileSync(
  new URL('../../../../scripts/480-membership-and-newsletter.sql', import.meta.url),
  'utf8',
)

function receiptQuery(rowType: string) {
  const match = page.match(
    new RegExp('query<' + rowType + '>\\(`([\\s\\S]*?)`, \\['),
  )
  assert.ok(match, `receipt still defines its ${rowType} query`)
  return match[1]
}

test('membership receipt looks up the stored transaction reference, not its response alias', () => {
  const txSchema = walletSchema.match(
    /CREATE TABLE IF NOT EXISTS transactions \(([\s\S]*?)\n\);/,
  )?.[1]
  assert.ok(txSchema)
  assert.match(txSchema, /\breference VARCHAR\(100\) UNIQUE NOT NULL/)
  assert.doesNotMatch(txSchema, /\bpayment_reference\b/)

  const query = receiptQuery('TxRow')
  assert.match(query, /\breference AS payment_reference\b/)
  assert.match(query, /WHERE reference = \$1\s+OR paystack_reference = \$1/)
  assert.doesNotMatch(query, /WHERE payment_reference\b/)
})

test('membership receipt reads invoice total using the existing amount response alias', () => {
  const invoiceSchema = walletSchema.match(
    /CREATE TABLE IF NOT EXISTS invoices \(([\s\S]*?)\n\);/,
  )?.[1]
  assert.ok(invoiceSchema)
  assert.match(invoiceSchema, /\btotal DECIMAL/)
  assert.match(invoiceSchema, /\btransaction_id VARCHAR\(36\) REFERENCES transactions\(id\)/)
  assert.doesNotMatch(invoiceSchema, /\bamount\b/)

  const query = receiptQuery('InvoiceRow')
  assert.match(query, /SELECT invoice_number, total AS amount, created_at/)
  assert.match(query, /FROM invoices\s+WHERE transaction_id = \$1/)
})

test('membership receipt buyer fields exist in the membership migration and hydration stays behind ownership', () => {
  const query = receiptQuery('UserRow')
  const fields = [...query.matchAll(/\bmembership_[a-z_]+\b/g)]
    .map(([field]) => field)
  assert.equal(new Set(fields).size, 6)
  for (const field of fields) {
    assert.match(membershipSchema, new RegExp('ADD COLUMN IF NOT EXISTS ' + field + '\\b'))
  }
  assert.match(query, /FROM users\s+WHERE id = \$1/)
  const ownerGate = page.indexOf('if (!isOwner && !isTeam) notFound()')
  assert.ok(ownerGate > page.indexOf('const isOwner = String(tx.user_id) === String(user.id)'))
  assert.ok(ownerGate < page.indexOf('query<UserRow>'))
  assert.ok(ownerGate < page.indexOf('query<InvoiceRow>'))
})
