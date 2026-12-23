import test from 'node:test'
import assert from 'node:assert/strict'
import { getCustomerGiftCard } from './customer-gift-card'

const records = [
  { id: '12', user_id: 'buyer', amount: '25000' },
  { id: 'gift-card-uuid', user_id: 'other', amount: '5000' },
]
function db(strings: TemplateStringsArray, ...values: unknown[]) {
  const query = strings.join('?')
  assert.match(query, /WHERE id::text = \? AND user_id::text = \?/)
  assert.doesNotMatch(query, /SELECT\s+\*|notes|assigned_to|verification_code|used_by|used_location/i)
  assert.match(query, /used_at/)
  return Promise.resolve(records.filter(row => row.id === values[0] && row.user_id === values[1]).map(({ id, amount }) => ({ id, amount })))
}
test('buyer can read their card with numeric id and normalized amount', async () => {
  assert.deepEqual(await getCustomerGiftCard({ id: 'buyer' }, '12', db), { status: 200, body: { request: { id: '12', amount: 25000 } } })
})
test('buyer can read their string id card', async () => {
  assert.equal((await getCustomerGiftCard({ id: 'other' }, 'gift-card-uuid', db)).status, 200)
})
test('other buyer and unknown id return the same 404', async () => {
  const denied = await getCustomerGiftCard({ id: 'buyer' }, 'gift-card-uuid', db)
  assert.deepEqual(denied, await getCustomerGiftCard({ id: 'buyer' }, 'unknown', db))
  assert.equal(denied.status, 404)
})
test('signed out returns 401 without querying', async () => {
  assert.equal((await getCustomerGiftCard(null, '12', () => { throw Error('must not query') })).status, 401)
})
test('malformed id returns identical 404 without querying', async () => {
  assert.deepEqual(await getCustomerGiftCard({ id: 'buyer' }, '../bad', () => { throw Error('must not query') }), { status: 404, body: { error: 'Gift card not found' } })
})
