import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { GIFT_CARD_ART, giftCardArtBox, giftCardArtSrc, type GiftCardArtId } from './gift-card-art'
import { GIFT_CARD_OCCASION_META_LIST, resolveOccasionMotif } from './gift-card-templates'

test('every occasion a customer can pick has a photo in the repo', () => {
  const ids = new Set<GiftCardArtId>(['classic', 'lotus', ...GIFT_CARD_OCCASION_META_LIST.map((o) => resolveOccasionMotif(o.occasion))])
  for (const id of [...ids, ...(Object.keys(GIFT_CARD_ART) as GiftCardArtId[])]) {
    assert.ok(GIFT_CARD_ART[id], id)
    assert.ok(existsSync(`public${giftCardArtSrc(id)}`), id)
  }
})

test('photos stay clear of the text column and inside the frame', () => {
  for (const id of Object.keys(GIFT_CARD_ART) as GiftCardArtId[]) {
    const { x, side } = giftCardArtBox(id, 100, 63)
    assert.ok(x > 54, `${id} starts at ${x}`)
    assert.ok(x + side < 98, `${id} ends at ${x + side}`)
  }
})
