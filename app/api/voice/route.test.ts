import test from 'node:test'
import assert from 'node:assert/strict'
import { NextRequest } from 'next/server'
import { POST } from './route'

const envNames = ['FISH_API_KEY', 'FISH_VOICE_YVONNE', 'FISH_VOICE_JUWON', 'FISH_TTS_MODEL', 'MISTRAL_API_KEY'] as const
function request(body: unknown) {
  return new NextRequest('https://example.test/api/voice', {
    method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' },
  })
}
async function fixture(run: () => Promise<void>) {
  const originalFetch = globalThis.fetch
  const original = Object.fromEntries(envNames.map((key) => [key, process.env[key]]))
  process.env.FISH_API_KEY = 'fixture-key'
  process.env.FISH_VOICE_YVONNE = 'fixture-female'
  process.env.FISH_VOICE_JUWON = 'fixture-male'
  delete process.env.FISH_TTS_MODEL
  delete process.env.MISTRAL_API_KEY
  globalThis.fetch = async () => { throw new Error('Unexpected network request') }
  try { await run() } finally {
    globalThis.fetch = originalFetch
    for (const key of envNames) {
      if (original[key] === undefined) delete process.env[key]
      else process.env[key] = original[key]
    }
  }
}

test('Fish request uses Bearer auth, s3-pro, selected reference and raw MP3 bytes', () => fixture(async () => {
  const bytes = new Uint8Array([73, 68, 51, 1, 2, 3])
  globalThis.fetch = async (url, init) => {
    assert.equal(url, 'https://api.fish.audio/v1/tts')
    assert.equal(init?.method, 'POST')
    assert.deepEqual(init?.headers, { Authorization: 'Bearer fixture-key', 'Content-Type': 'application/json', model: 's3-pro' })
    assert.deepEqual(JSON.parse(init?.body as string), { text: 'Ẹ n lẹ. Skin care in Lagos.', reference_id: 'fixture-male', format: 'mp3' })
    assert.equal(init?.cache, 'no-store')
    assert.ok(init?.signal instanceof AbortSignal)
    return new Response(bytes, { headers: { 'Content-Type': 'audio/mpeg' } })
  }
  const response = await POST(request({ text: 'Ẹ n lẹ. Skin care in Lagos.', voice: 'juwon' }))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('content-type'), 'audio/mpeg')
  assert.equal(response.headers.get('content-length'), '6')
  assert.equal(response.headers.get('cache-control'), 'private, max-age=60')
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), bytes)
}))

test('default Yvonne, 4000-character cap and optional Fish test-tier model', () => fixture(async () => {
  process.env.FISH_TTS_MODEL = 's3-pro-free'
  globalThis.fetch = async (_url, init) => {
    const body = JSON.parse(init?.body as string)
    assert.equal(body.reference_id, 'fixture-female')
    assert.equal(body.text.length, 4000)
    assert.equal((init?.headers as Record<string, string>).model, 's3-pro-free')
    return new Response('fixture-audio', { headers: { 'Content-Type': 'application/octet-stream' } })
  }
  assert.equal((await POST(request({ text: 'x'.repeat(4500), voice: 'stale-voice' }))).status, 200)
}))

test('missing key or selected voice fails closed without provider request', () => fixture(async () => {
  delete process.env.FISH_API_KEY
  assert.equal((await POST(request({ text: 'Hi' }))).status, 503)
  process.env.FISH_API_KEY = 'fixture-key'
  process.env.FISH_VOICE_JUWON = ' '
  assert.equal((await POST(request({ text: 'Hi', voice: 'juwon' }))).status, 503)
}))

test('invalid text and malformed JSON return 400 before calling Fish', () => fixture(async () => {
  for (const body of [null, {}, { text: 42 }, { text: '' }, { text: '   ' }]) {
    assert.equal((await POST(request(body))).status, 400)
  }
  assert.equal((await POST(new NextRequest('https://example.test/api/voice', { method: 'POST', body: '{' }))).status, 400)
}))

test('provider auth, rate limit and server errors are sanitized 502 responses', () => fixture(async () => {
  for (const status of [401, 429, 500]) {
    globalThis.fetch = async () => new Response('private provider account detail', { status })
    const response = await POST(request({ text: 'Hi' }))
    assert.equal(response.status, 502)
    assert.deepEqual(await response.json(), { error: 'Voice generation failed' })
  }
}))

test('rejects empty audio and non-audio provider responses', () => fixture(async () => {
  for (const response of [new Response('', { headers: { 'Content-Type': 'audio/mpeg' } }), new Response('{}', { headers: { 'Content-Type': 'application/json' } })]) {
    globalThis.fetch = async () => response
    assert.equal((await POST(request({ text: 'Hi' }))).status, 502)
  }
}))

test('provider timeout/network failure is sanitized', () => fixture(async () => {
  globalThis.fetch = async () => { throw new DOMException('provider timeout', 'TimeoutError') }
  const response = await POST(request({ text: 'Hi' }))
  assert.equal(response.status, 502)
  assert.deepEqual(await response.json(), { error: 'Voice generation failed' })
}))
