import test from 'node:test'
import assert from 'node:assert/strict'
import { DERMA_LIVE_VOICES, resolveLiveVoice } from './derma-live-voices'

test('keeps Yvonne and Juwon names, slugs, personas and previews', () => {
  assert.deepEqual(DERMA_LIVE_VOICES.map(({ id, name, gender }) => ({ id, name, gender })), [
    { id: 'yvonne', name: 'Yvonne', gender: 'female' },
    { id: 'juwon', name: 'Juwon', gender: 'male' },
  ])
  assert.match(DERMA_LIVE_VOICES[1].tagline, /Yoruba/)
  assert.ok(DERMA_LIVE_VOICES.every((voice) => voice.previewText.includes(voice.name)))
})

test('resolves catalog slugs and safely defaults stale/unknown values', () => {
  assert.equal(resolveLiveVoice('juwon').id, 'juwon')
  for (const id of [null, undefined, '', 'old-provider-uuid', 'unknown']) {
    assert.equal(resolveLiveVoice(id).id, 'yvonne')
  }
})

test('reads per-persona Fish overrides without mutating the public catalog', () => {
  const original = process.env.FISH_VOICE_JUWON
  try {
    process.env.FISH_VOICE_JUWON = '  approved-male-reference  '
    assert.equal(resolveLiveVoice('juwon').fishReferenceId, 'approved-male-reference')
    assert.equal(DERMA_LIVE_VOICES[1].fishReferenceId, '')
    process.env.FISH_VOICE_JUWON = ' '
    assert.equal(resolveLiveVoice('juwon').fishReferenceId, '')
  } finally {
    if (original === undefined) delete process.env.FISH_VOICE_JUWON
    else process.env.FISH_VOICE_JUWON = original
  }
})
