import test from 'node:test'
import assert from 'node:assert/strict'
import {
  clearChatProviderHealthCache,
  markChatProviderUnhealthy,
  pickFirstHealthyChatProvider,
  type ProviderPick,
} from './ai-chain'
import { isLocalAssetUrl, resolveDisplayAvatar } from './avatar-utils'

const fakeChain: ProviderPick[] = [
  { name: 'primary-model', model: {} as ProviderPick['model'] },
  { name: 'backup-model', model: {} as ProviderPick['model'] },
]

test('pickFirstHealthyChatProvider caches healthy probes for 45s and skips repeat pings', async () => {
  clearChatProviderHealthCache()
  let pingCount = 0
  const pingFn = async () => {
    pingCount += 1
    return true
  }

  const first = await pickFirstHealthyChatProvider(fakeChain, 500, {
    now: 10_000,
    pingFn,
  })
  assert.equal(first.healthy, true)
  assert.equal(first.pick.name, 'primary-model')
  assert.equal(first.fromCache, false)
  assert.equal(pingCount, 1)

  // Within 45s TTL -> instant cache hit, zero extra pings
  const second = await pickFirstHealthyChatProvider(fakeChain, 500, {
    now: 40_000,
    pingFn,
  })
  assert.equal(second.healthy, true)
  assert.equal(second.pick.name, 'primary-model')
  assert.equal(second.fromCache, true)
  assert.equal(pingCount, 1)

  // Past 45s TTL -> probes again
  const third = await pickFirstHealthyChatProvider(fakeChain, 500, {
    now: 60_000,
    pingFn,
  })
  assert.equal(third.healthy, true)
  assert.equal(third.fromCache, false)
  assert.equal(pingCount, 2)
})

test('markChatProviderUnhealthy immediately fails over to the next provider', async () => {
  clearChatProviderHealthCache()
  const pinged: string[] = []
  const pingFn = async (pick: ProviderPick) => {
    pinged.push(pick.name)
    return true
  }

  await pickFirstHealthyChatProvider(fakeChain, 500, { now: 1_000, pingFn })
  assert.deepEqual(pinged, ['primary-model'])

  // Simulate mid-stream failure on primary -> invalidate immediately
  markChatProviderUnhealthy('primary-model', 2_000)

  const next = await pickFirstHealthyChatProvider(fakeChain, 500, {
    now: 3_000,
    pingFn,
  })
  assert.equal(next.healthy, true)
  assert.equal(next.pick.name, 'backup-model')
  assert.deepEqual(pinged, ['primary-model', 'backup-model'])
})

test('pickFirstHealthyChatProvider re-probes cooled-down provider if backup also fails', async () => {
  clearChatProviderHealthCache()
  markChatProviderUnhealthy('primary-model', 1_000)
  const pinged: string[] = []
  const pingFn = async (pick: ProviderPick) => {
    pinged.push(pick.name)
    return pick.name === 'primary-model'
  }

  const res = await pickFirstHealthyChatProvider(fakeChain, 500, {
    now: 2_000,
    pingFn,
  })
  assert.equal(res.healthy, true)
  assert.equal(res.pick.name, 'primary-model')
  assert.deepEqual(pinged, ['backup-model', 'primary-model'])
})

test('avatar helpers distinguish local optimizable portraits from external URLs', () => {
  assert.equal(isLocalAssetUrl('/avatars/admin-female-default.jpg'), true)
  assert.equal(isLocalAssetUrl('https://cdn.example.com/u.jpg'), false)
  assert.equal(isLocalAssetUrl('data:image/png;base64,abc'), false)
  assert.equal(
    resolveDisplayAvatar(null, 'admin', 'female'),
    '/avatars/admin-female-default.jpg',
  )
})
