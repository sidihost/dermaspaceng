import assert from 'node:assert/strict'
import { test } from 'node:test'
import { birthdayEmailFixture } from './helpers/birthday-email'

for (const belated of [false, true]) {
  test(`birthday email is only a linked flyer, with the normal footer (${belated ? 'belated' : 'on time'})`, async () => {
    const { api, sent } = birthdayEmailFixture()
    await api.sendBirthdayEmail({ email: 'fixture@example.invalid', firstName: 'Ada', belated, includeRecapLink: true, token: 'unused-fixture-token' })
    assert.equal(sent.length, 1)
    const mail = sent[0]
    const body = mail.html.match(/<td class="ds-content"[^>]*>([\s\S]*?)<\/td>/)?.[1] || ''
    assert.equal((body.match(/<img /g) || []).length, 2)
    assert.equal((body.match(/<a /g) || []).length, 1)
    assert.match(body, /href="https:\/\/www\.dermaspaceng\.com\/booking"/)
    assert.doesNotMatch(body, /<h1|<p|Glow Year|birthday treat|ds-btn|<button/)
    assert.match(mail.html, /class="ds-footer"/)
    assert.match(mail.html, /237b Muri Okunola St/)
    assert.doesNotMatch(mail.html, /Glow Year|unused-fixture-token/)
    assert.match(mail.text, /Ada/)
    assert.match(mail.text, /https:\/\/www\.dermaspaceng\.com\/booking/)
    assert.match(mail.text, /Dermaspace/)
    assert.equal(mail.subject.includes('belated'), belated)
    assert.equal(body.includes('belated=1'), belated)
    assert.equal(mail.text.includes('belated'), belated)
    assert.equal(body.includes('Happy belated birthday'), belated)
  })
}

test('unsupported, missing and long names keep the belated plain flyer', async () => {
  for (const firstName of ['', '李', 'a'.repeat(25)]) {
    const { api, sent } = birthdayEmailFixture()
    await api.sendBirthdayEmail({ email: 'fixture@example.invalid', firstName, belated: true })
    assert.match(sent[0].html, /birthday-flyer\?belated=1"/)
    assert.doesNotMatch(sent[0].html, /birthday-flyer\?name=/)
    assert.match(sent[0].html, /alt="Happy belated birthday/)
  }
})

test('a missing signing secret still uses a belated flyer without delivery-side token minting', async () => {
  const { api, sent } = birthdayEmailFixture({
    './birthday-flyer': { birthdayFlyerUrl: () => { throw new Error('No signing secret configured') } },
  })
  await api.sendBirthdayEmail({ email: 'fixture@example.invalid', firstName: 'Ada', userId: 'fixture-user', dob: '2000-01-01', belated: true })
  assert.match(sent[0].html, /birthday-flyer\?belated=1"/)
})
