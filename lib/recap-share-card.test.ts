import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { ShareCardPicture } from '../components/celebrations/share-card-picture'
import type { RecapPayload } from './birthday'
import { getCelebrationThemeCopy, type CelebrationOccasion } from './celebrations'
import { buildShareData, getShareCardColors, getShareCardContent, shareCardImageUrl, shareCardOwnerSize } from './recap-share-card'

const OCCASIONS: CelebrationOccasion[] = ['birthday', 'christmas', 'new-year']

const recap: RecapPayload = {
  user: { firstName: 'Ada', lastName: 'Obi' },
  isBirthdayToday: true,
  birthday: '1996-12-30',
  joinedOn: '2024-03-05',
  daysWithUs: 1031,
  stats: {
    totalBookings: 3,
    totalSpentNaira: 987654,
    topTreatment: 'Deep Cleansing Facial',
    topTreatmentCount: 2,
    topLocation: 'Victoria Island',
    topLocationCount: 3,
    busiestMonth: 'OCT',
  },
}

test('the share picture never shows the amount spent', () => {
  for (const occasion of OCCASIONS) {
    const html = renderToStaticMarkup(
      createElement(ShareCardPicture, {
        content: getShareCardContent(recap, getCelebrationThemeCopy(occasion, recap)),
        colors: getShareCardColors(occasion),
        scene: '',
        emblem: '',
      }),
    )
    assert.ok(html.includes('1,031') && html.includes('Deep Cleansing Facial'))
    for (const amount of ['₦', '987', 'NGN', 'Invested', 'spent']) assert.ok(!html.includes(amount), `${occasion}: ${amount}`)
  }
})

test('the card names its owner and counts one visit in the singular', () => {
  const theme = getCelebrationThemeCopy('new-year', recap)
  const one = { ...recap, daysWithUs: 1, stats: { ...recap.stats, totalBookings: 1 } }
  assert.equal(getShareCardContent(recap, theme).owner, "Ada's")
  assert.deepEqual(getShareCardContent(one, theme).facts.map((f) => f.label), ['Day with us', 'Visit'])
  assert.equal(getShareCardContent({ ...recap, user: { firstName: ' ', lastName: null } }, theme).owner, 'My')
})

test('long names step down in size and the token stays in the picture address', () => {
  assert.ok(shareCardOwnerSize("Oluwafunmilayo's") < shareCardOwnerSize("Ada's"))
  assert.equal(shareCardImageUrl('new-year', 'v1.a+b'), '/api/celebrations/share-card?occasion=new-year&token=v1.a%2Bb')
})

test('a picture is shared alone; text and link go only when there is no picture', () => {
  const message = { title: 'Hello 2027 Wrap', text: "Ada's wrap", url: 'https://www.dermaspaceng.com' }
  const picture = new File(['x'], 'dermaspace-new-year.png', { type: 'image/png' })
  assert.deepEqual(Object.keys(buildShareData(picture, message)), ['files'])
  assert.deepEqual(buildShareData(null, message), message)
})
