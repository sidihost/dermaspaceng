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
  assert.equal(birthdayFlyerNameSize('Ada'), 230)
  assert.ok(birthdayFlyerNameSize('Oluwatobiloba') < 115)
})

test('the approved headline stays in bounds for 24 characters, accents and missing names', () => {
  for (const name of ['OluwatobilobaOluwatobiloba'.slice(0, 24), 'W'.repeat(24), 'Olúwaṣeun']) {
    assert.equal(birthdayFlyerName(name), name)
    const size = birthdayFlyerNameSize(name)
    assert.ok(size > 30 && size <= 230)
  }
  assert.ok(birthdayFlyerNameSize('W'.repeat(24)) < birthdayFlyerNameSize('i'.repeat(24)))
  assert.equal(birthdayFlyerName(undefined), null)
})

test('belated artwork is selected for personalized and fallback names', () => {
  for (const name of ['Ada', 'Olúwaṣeun', 'there', '李', 'W'.repeat(25)]) {
    const url = new URL(birthdayFlyerUrl(ORIGIN, name, true))
    assert.equal(url.searchParams.get('belated'), '1')
    assert.equal(url.searchParams.has('name'), birthdayFlyerName(name) !== null)
  }
})
