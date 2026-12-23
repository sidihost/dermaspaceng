import test from 'node:test'
import assert from 'node:assert/strict'
import { cardAmountText, wrapCardName, renderGiftCardCanvas } from './gift-card-canvas'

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


test('receipt canvas draws main labels with currency parity', async () => {
  const text: string[] = []
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document')
  const originalPath = Object.getOwnPropertyDescriptor(globalThis, 'Path2D')
  const context = new Proxy({}, {
    get: (_, key) => key === 'measureText' ? (value: string) => ({ width: value.length * 5 }) : key === 'fillText' ? (value: string) => text.push(value) : () => {},
    set: () => true,
  })
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { createElement: () => ({ getContext: () => context }) } })
  Object.defineProperty(globalThis, 'Path2D', { configurable: true, value: class {} })
  try {
    await renderGiftCardCanvas({
      surfaceHex: '#7B2D8E', accentHex: '#5A1D6A', motif: 'classic', recipientName: 'Riley',
      senderName: 'Sam', amountText: 'NGN 50,000', editionLabel: 'Signature Edition',
      cardFont: 'serif', sansFont: 'sans-serif', whiteLogo: null, logoAspect: 4,
    })
    for (const label of ['DERMASPACE', 'GIFT CARD', 'PRESENTED TO', 'CARD VALUE', 'From: ', '₦50,000', 'Signature Edition']) assert.ok(text.includes(label), label)
    assert.ok(!text.includes('A gift for'))
    assert.ok(!text.includes('Signature Edition gift card'))
  } finally {
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument)
    else Reflect.deleteProperty(globalThis, 'document')
    if (originalPath) Object.defineProperty(globalThis, 'Path2D', originalPath)
    else Reflect.deleteProperty(globalThis, 'Path2D')
  }
})
