import assert from 'node:assert/strict'
import { test } from 'node:test'
import { birthdayFlyerName, birthdayFlyerNameSize, birthdayFlyerUrl, verifiedBirthdayFlyerName } from './birthday-flyer'

process.env.JWT_SECRET ||= 'test-secret-for-birthday-flyer-0123456789'
const ORIGIN = 'https://www.dermaspaceng.com'

test('the flyer prints real first names, including Yoruba and Igbo spellings', () => {
  for (const name of ['Ada', 'Olúwaṣeun', 'Ọlá', 'Ẹniọlá', 'Mary-Jane', "D'Angelo", 'Zoë']) {
    const url = new URL(birthdayFlyerUrl(ORIGIN, name))
    assert.equal(verifiedBirthdayFlyerName(url.searchParams.get('name'), url.searchParams.get('sig')), name.normalize('NFC'))
  }
})

test('names it cannot print fall back to the plain flyer', () => {
  for (const name of ['', '  ', 'there', null, '😀', '<b>x</b>', '李', 'a'.repeat(25)]) assert.equal(birthdayFlyerName(name), null)
  assert.equal(birthdayFlyerUrl(ORIGIN, 'there'), `${ORIGIN}/api/email/birthday-flyer`)
})

test('changed or unsigned names are never printed', () => {
  const sig = new URL(birthdayFlyerUrl(ORIGIN, 'Ada')).searchParams.get('sig')
  assert.equal(verifiedBirthdayFlyerName('Free money', sig), null)
  assert.equal(verifiedBirthdayFlyerName('Ada', null), null)
  assert.equal(verifiedBirthdayFlyerName('Ada', 'x'), null)
})

test('long names shrink to stay on one line', () => {
  assert.equal(birthdayFlyerNameSize('Ada'), 190)
  assert.ok(birthdayFlyerNameSize('Oluwatobiloba') < 115)
})
