import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DERMA_SYSTEM_PROMPT,
  buildDermaUserContext,
  buildDermaSystemPrompt,
  sanitizeAssistantDashes,
} from './derma-prompt'

test('DERMA_SYSTEM_PROMPT has zero em dashes, en dashes, or prose spaced hyphens', () => {
  assert.equal(DERMA_SYSTEM_PROMPT.includes('\u2014'), false, 'prompt must not contain em dashes')
  assert.equal(DERMA_SYSTEM_PROMPT.includes('\u2013'), false, 'prompt must not contain en dashes')
  assert.equal(/ - /.test(DERMA_SYSTEM_PROMPT), false, 'prompt must not contain spaced hyphens')
})

test('DERMA_SYSTEM_PROMPT enforces professional tone, brevity, rare naming, and no dashes', () => {
  assert.match(DERMA_SYSTEM_PROMPT, /professional, composed, courteous, and highly intelligent/i)
  assert.match(DERMA_SYSTEM_PROMPT, /NAME DISCIPLINE/i)
  assert.match(DERMA_SYSTEM_PROMPT, /STRICT NO-DASH RULE/i)
  assert.match(DERMA_SYSTEM_PROMPT, /1 to 2 crisp sentences/i)
  assert.match(DERMA_SYSTEM_PROMPT, /2 to 3 focused sentences/i)
  assert.doesNotMatch(DERMA_SYSTEM_PROMPT, /Address them by name/i)
  assert.doesNotMatch(DERMA_SYSTEM_PROMPT, /wassup|abeg/i)
})

test('buildDermaUserContext does not force name repetition and has zero em/en dashes', () => {
  const signedIn = buildDermaUserContext(
    {
      name: 'Tolu',
      preferences: { skinType: 'Oily', concerns: ['Acne'], location: 'Ikoyi' },
    },
    true,
    { wallet: true, bookings: false },
    ['Prefers morning appointments'],
    true,
  )
  assert.doesNotMatch(signedIn, /\.\s*Address them by name\./)
  assert.match(signedIn, /Do NOT address them by name in routine replies/i)
  assert.equal(signedIn.includes('\u2014'), false)
  assert.equal(signedIn.includes('\u2013'), false)

  const signedOut = buildDermaUserContext({}, false, undefined, undefined, false)
  assert.match(signedOut, /ACCOUNT ACCESS: SIGNED OUT/)
  assert.equal(signedOut.includes('\u2014'), false)
  assert.equal(signedOut.includes('\u2013'), false)

  const disconnected = buildDermaUserContext({ name: 'Ada' }, false, undefined, undefined, true)
  assert.match(disconnected, /ACCOUNT ACCESS: DISCONNECTED/)
  assert.equal(disconnected.includes('\u2014'), false)
  assert.equal(disconnected.includes('\u2013'), false)
})

test('buildDermaSystemPrompt includes voice mode and toggles without em/en dashes', () => {
  const full = buildDermaSystemPrompt({
    liveWebsiteKnowledge: 'LIVE STATUS: Booking is active.',
    userInfo: { name: 'Ada' },
    accountAccessConsent: true,
    isLoggedIn: true,
    memoryEnabled: false,
    proactiveSuggestions: false,
    voiceMode: true,
    responseLanguage: 'French',
  })
  assert.match(full, /VOICE CALL MODE: ACTIVE/)
  assert.match(full, /MEMORY SETTING: DISABLED/)
  assert.match(full, /PROACTIVE SUGGESTIONS: DISABLED/)
  assert.match(full, /RESPONSE LANGUAGE: French/)
  assert.equal(full.includes('\u2014'), false)
  assert.equal(full.includes('\u2013'), false)
})

test('sanitizeAssistantDashes removes em/en/spaced prose dashes cleanly', () => {
  assert.equal(
    sanitizeAssistantDashes('Your wallet balance is **₦12,500** — tap Top up below.'),
    'Your wallet balance is **₦12,500**, tap Top up below.',
  )
  assert.equal(
    sanitizeAssistantDashes('Done — your phone number has been updated.'),
    'Done. Your phone number has been updated.',
  )
  assert.equal(
    sanitizeAssistantDashes('Got it — your appointment is confirmed.'),
    'Got it. Your appointment is confirmed.',
  )
  assert.equal(
    sanitizeAssistantDashes('This treatment calms redness - and helps restore your barrier.'),
    'This treatment calms redness, and helps restore your barrier.',
  )
  assert.equal(
    sanitizeAssistantDashes('Plan for 15–20 minutes at our Victoria Island branch.'),
    'Plan for 15-20 minutes at our Victoria Island branch.',
  )
})

test('sanitizeAssistantDashes preserves markdown bullets, horizontal rules, compound words, ranges, code, and URLs', () => {
  const sample = [
    'Here is a concise summary:',
    '- Anti-aging in-spa facial (10:00 AM - 7:00 PM)',
    '- Open Tue - Thu for `BK-0423` on 2026-06-15',
    '- See [our gift cards](/gift-cards) or https://dermaspaceng.com/facial-treatments?ref=a-b',
    '---',
    '```',
    'const label = "keep — inside code"',
    '```',
  ].join('\n')

  assert.equal(sanitizeAssistantDashes(sample), sample)
})
