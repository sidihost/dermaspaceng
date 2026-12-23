import test from 'node:test'
import assert from 'node:assert/strict'
import { cardAmountText, wrapCardName } from './gift-card-canvas'

const measure = (text: string) => text.length

test('receipt card shows the naira sign like the card on screen', () => {
  assert.equal(cardAmountText('NGN 50,000'), '\u20A650,000')
  assert.equal(cardAmountText('$50'), '$50')
})

test('long names wrap to two lines and never run into the photo', () => {
  assert.deepEqual(wrapCardName('Riley Jordan', measure, 20), ['Riley Jordan'])
  assert.deepEqual(wrapCardName('Oluwaseun Adebayo-Williams', measure, 20), ['Oluwaseun', 'Adebayo-Williams'])
  const long = wrapCardName('Oluwaseun Temitope Adebayo Williams Okonkwo', measure, 20)
  assert.equal(long.length, 2)
  assert.ok(long.every((line) => line.length <= 20))
})
