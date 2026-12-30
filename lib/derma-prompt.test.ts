import test from 'node:test'
import assert from 'node:assert/strict'
import {
  DERMA_SYSTEM_PROMPT,
  buildDermaUserContext,
  buildDermaSystemPrompt,
  sanitizeAssistantDashes,
  sanitizeAssistantReply,
} from './derma-prompt'
import {
  buildCanonicalWebsiteFactsPrompt,
  formatLiveWebsiteStatus,
} from './derma-knowledge'

test('DERMA_SYSTEM_PROMPT has zero em dashes, en dashes, or prose spaced hyphens', () => {
  assert.equal(DERMA_SYSTEM_PROMPT.includes('\u2014'), false, 'prompt must not contain em dashes')
  assert.equal(DERMA_SYSTEM_PROMPT.includes('\u2013'), false, 'prompt must not contain en dashes')
  assert.equal(/ - /.test(DERMA_SYSTEM_PROMPT), false, 'prompt must not contain spaced hyphens')
})

test('DERMA_SYSTEM_PROMPT enforces short-by-default replies, first-principles intelligence, rare naming, and no dashes', () => {
  assert.match(DERMA_SYSTEM_PROMPT, /SHORT BY DEFAULT, LONG ONLY WHEN NECESSARY/i)
  assert.match(DERMA_SYSTEM_PROMPT, /1 to 2 sharp, high-signal sentences/i)
  assert.match(DERMA_SYSTEM_PROMPT, /UNWAVERING PROFESSIONALISM ON CASUAL INPUT/i)
  assert.match(DERMA_SYSTEM_PROMPT, /BANNED CASUAL PHRASES/i)
  assert.match(DERMA_SYSTEM_PROMPT, /no worries/i)
  assert.match(DERMA_SYSTEM_PROMPT, /ZERO EMOJIS/i)
  assert.match(DERMA_SYSTEM_PROMPT, /FIRST-PRINCIPLES ESTHETIC INTELLIGENCE/i)
  assert.match(DERMA_SYSTEM_PROMPT, /DECISIVE OVER VERBOSE/i)
  assert.match(DERMA_SYSTEM_PROMPT, /NAME DISCIPLINE/i)
  assert.match(DERMA_SYSTEM_PROMPT, /STRICT NO-DASH RULE/i)
  assert.doesNotMatch(DERMA_SYSTEM_PROMPT, /\.\s*Address them by name\./)
  assert.doesNotMatch(DERMA_SYSTEM_PROMPT, /wassup|abeg/i)
  assert.doesNotMatch(DERMA_SYSTEM_PROMPT, /\bconcierge\b/i)
  assert.doesNotMatch(DERMA_SYSTEM_PROMPT, /\bclinical\b/i)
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
  assert.match(signedOut, /works while signed out.*sendPasswordResetEmail/)
  assert.match(signedOut, /navigateToPage with consultation/)
  assert.equal(signedOut.includes('\u2014'), false)
  assert.equal(signedOut.includes('\u2013'), false)

  const disconnected = buildDermaUserContext({ name: 'Ada' }, false, undefined, undefined, true)
  assert.match(disconnected, /ACCOUNT ACCESS: DISCONNECTED/)
  assert.equal(disconnected.includes('\u2014'), false)
  assert.equal(disconnected.includes('\u2013'), false)
})

test('buildDermaSystemPrompt appends final recency check and keeps full prompt dash-free', () => {
  const liveWebsiteKnowledge = [
    buildCanonicalWebsiteFactsPrompt(),
    formatLiveWebsiteStatus({
      flags: [],
      effectiveMap: { booking: true },
      maintenance: { enabled: false, message: '', eta: null },
    }),
  ].join('\n\n')

  const full = buildDermaSystemPrompt({
    liveWebsiteKnowledge,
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
  assert.match(full, /FINAL CHECK BEFORE REPLYING:[\s\S]*1 to 2 sentences by default/)
  assert.equal(full.includes('\u2014'), false, 'assembled system prompt must have zero em dashes')
  assert.equal(full.includes('\u2013'), false, 'assembled system prompt must have zero en dashes')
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

test('sanitizeAssistantReply strips emojis and normalizes casual filler openers cleanly', () => {
  assert.equal(
    sanitizeAssistantReply("Hey there! 😊 What's up, anything I can help you with today?"),
    'Hello. Anything I can help you with today?',
  )
  assert.equal(
    sanitizeAssistantReply('No worries! Let me know if you would like to book.'),
    'Understood. Let me know if you would like to book.',
  )
  assert.equal(
    sanitizeAssistantReply('No worries, I am ready whenever you are.'),
    'Understood. I am ready whenever you are.',
  )
  assert.equal(
    sanitizeAssistantReply('No problem — your booking is still active.'),
    'Understood. Your booking is still active.',
  )
  assert.equal(
    sanitizeAssistantReply('Your wallet balance is **₦12,500**. Tap **Top up** below.'),
    'Your wallet balance is **₦12,500**. Tap **Top up** below.',
  )
})

