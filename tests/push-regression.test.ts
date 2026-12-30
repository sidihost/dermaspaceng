import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

test('a repeated browser notification alerts again and retains its click target', async () => {
  const handlers: Record<string, Function> = {}
  const shown: any[] = []
  let waiting: Promise<unknown>
  const self = {
    addEventListener: (name: string, fn: Function) => { handlers[name] = fn },
    registration: { showNotification: async (title: string, options: any) => { shown.push({ title, ...options }) } },
    clients: { matchAll: async () => [], openWindow: async (url: string) => url },
    location: { origin: 'https://dermaspaceng.com' },
  }
  runInNewContext(readFileSync('public/sw.js', 'utf8'), { self, URL })
  for (let i = 0; i < 2; i++) {
    handlers.push({
      data: { json: () => ({ title: 'Reply', body: `Reply ${i}`, tag: 'reply', url: '/dashboard/support/T-1' }) },
      waitUntil: (p: Promise<unknown>) => { waiting = p },
    })
    await waiting!
  }
  assert.equal(shown.length, 2)
  assert.equal(shown[1].renotify, true)
  assert.equal(shown[1].data.url, '/dashboard/support/T-1')
  const opened: string[] = []
  self.clients.openWindow = async (url: string) => { opened.push(url); return url }
  handlers.notificationclick({
    notification: { data: shown[1].data, close() {} },
    waitUntil: (p: Promise<unknown>) => { waiting = p },
  })
  await waiting!
  assert.equal(opened[0], 'https://dermaspaceng.com/dashboard/support/T-1')
  handlers.notificationclick({
    notification: { data: { url: 'https://evil.example/phish' }, close() {} },
    waitUntil: (p: Promise<unknown>) => { waiting = p },
  })
  await waiting!
  assert.equal(opened[1], '/dashboard')
})

for (const path of [
  'app/api/tickets/[ticketId]/reply/route.ts',
  'app/api/user/consultations/[id]/reply/route.ts',
  'app/api/consultation/track/[token]/reply/route.ts',
  'app/api/appeals/route.ts',
]) {
  test(`${path} explicitly opts into operator push`, () => {
    assert.match(readFileSync(path, 'utf8'), /notifyAdmins\(\{[\s\S]*?push:\s*true/)
  })
}

test('staff replies use the preference-aware notification path, not a direct push bypass', () => {
  const source = readFileSync('app/api/admin/reply/route.ts', 'utf8')
  assert.match(source, /await notifyUser\(/)
  assert.doesNotMatch(source, /await sendPushToUser\(/)
})
