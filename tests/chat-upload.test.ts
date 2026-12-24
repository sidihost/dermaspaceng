import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

// Exercise the real handler with the shared auth resolver stubbed, without a DB.
function harness(sessionId?: string) {
  let authCalls = 0
  let formReads = 0
  let retainedUploads = 0
  const source = readFileSync('app/api/chat/upload/route.ts', 'utf8')
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText
  const module = { exports: {} as { POST: (req: Request) => Promise<Response> } }
  const imports: Record<string, unknown> = {
    'next/server': { NextResponse: { json: Response.json } },
    'next/headers': { cookies: async () => ({
      get: () => sessionId ? { value: sessionId } : undefined,
    }) },
    '@/lib/auth': { getCurrentUser: async () => {
      authCalls++
      return sessionId === 'valid-session' ? { id: 'user-1' } : null
    } },
  }
  runInNewContext(compiled, {
    module, exports: module.exports, File, Buffer,
    Map: class extends Map {
      set(key: unknown, value: unknown) {
        retainedUploads++
        return super.set(key, value)
      }
    },
    require(name: string) {
      if (!(name in imports)) throw new Error(`Unexpected import: ${name}`)
      return imports[name]
    },
    console: { error() {} },
  }, { filename: 'app/api/chat/upload/route.ts' })
  return {
    get authCalls() { return authCalls },
    get formReads() { return formReads },
    get retainedUploads() { return retainedUploads },
    async post(file: File | null = new File(['image'], 'skin.png', { type: 'image/png' })) {
      const form = new FormData()
      if (file) form.set('file', file)
      const req = new Request('https://example.invalid/api/chat/upload', {
        method: 'POST', body: form,
        headers: sessionId ? { cookie: `session_id=${sessionId}` } : {},
      })
      const readForm = req.formData.bind(req)
      req.formData = async () => {
        formReads++
        return readForm()
      }
      return module.exports.POST(req)
    },
  }
}

for (const [label, sessionId] of [['no cookie', undefined], ['invalid session', 'invalid-session']]) {
  test(`chat upload rejects ${label} with the existing 401 response`, async () => {
    const h = harness(sessionId)
    const response = await h.post()
    assert.equal(response.status, 401)
    assert.deepEqual(await response.json(), { error: 'Sign in to upload images.' })
    assert.equal(h.formReads, 0)
  })
}

test('chat upload validates a session and preserves all attachment response fields', async () => {
  const h = harness('valid-session')
  const response = await h.post()
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    url: `data:image/png;base64,${Buffer.from('image').toString('base64')}`,
    contentType: 'image/png', name: 'skin.png', size: 5,
  })
  assert.equal(h.authCalls, 1)
})

test('chat upload rejects an unsupported type', async () => {
  const response = await harness('valid-session').post(new File(['text'], 'note.txt', { type: 'text/plain' }))
  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), { error: 'Unsupported image type. Use JPG, PNG, WEBP or GIF.' })
})

test('chat upload rejects files larger than 8 MB', async () => {
  const response = await harness('valid-session').post(new File([new Uint8Array(8 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' }))
  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), { error: 'Image too large (max 8 MB).' })
})

test('chat upload rejects a missing file', async () => {
  const response = await harness('valid-session').post(null)
  assert.equal(response.status, 400)
  assert.deepEqual(await response.json(), { error: 'No file provided.' })
})

test('chat upload does not retain images in a module-level Map across requests', async () => {
  const h = harness('valid-session')
  for (let i = 0; i < 3; i++) assert.equal((await h.post()).status, 200)
  assert.equal(h.retainedUploads, 0)
})
