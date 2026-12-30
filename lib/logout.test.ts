import assert from 'node:assert/strict'
import test from 'node:test'
import { performLogout } from './logout'

async function signOutWith(reply: () => Promise<Response>) {
  const original = globalThis.fetch
  const calls: string[] = []
  globalThis.fetch = (async (url: string) => {
    calls.push(String(url))
    return reply()
  }) as typeof fetch
  try {
    return { ended: await performLogout(), calls }
  } finally {
    globalThis.fetch = original
  }
}

test('signing out is confirmed only when the server ended the session', async () => {
  const { ended, calls } = await signOutWith(async () => new Response('{}', { status: 200 }))
  assert.equal(ended, true)
  assert.deepEqual(calls, ['/api/auth/logout'])
})

test('offline or a server error is never reported as signed out', async () => {
  assert.equal((await signOutWith(async () => { throw new TypeError('offline') })).ended, false)
  assert.equal((await signOutWith(async () => new Response('', { status: 503 }))).ended, false)
})
