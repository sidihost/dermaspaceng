import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

// Execute the real route with isolated database, auth and email boundaries.
// No database or SMTP credentials are needed and no email leaves this test.
function loadRoute(path: string, dependencies: Record<string, unknown>) {
  const source = readFileSync(resolve(path), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  })
  const exports: Record<string, any> = {}
  runInNewContext(outputText, {
    exports,
    require: (name: string) => {
      if (name === 'next/server') return { NextResponse: Response }
      assert.ok(name in dependencies, `Unexpected dependency: ${name}`)
      return dependencies[name]
    },
    process: { env: {} },
    console,
  })
  return exports
}

const sendRoute = 'app/api/admin/newsletter/campaigns/[id]/send/route.ts'
const walletRoute = 'app/api/wallet/settings/route.ts'
const campaignId = '00000000-0000-4000-8000-000000000001'

for (const audience of ['customers', 'subscribers']) {
  test(`refuses an over-cap ${audience} audience before writing or sending`, async () => {
    let queries = 0
    const route = loadRoute(sendRoute, {
      '@/lib/auth': { requireAdmin: async () => undefined },
      '@/lib/email': { sendNewsletterCampaign: async () => assert.fail('Must not send') },
      '@/lib/db': {
        sql: async (strings: TemplateStringsArray, ...values: unknown[]) => {
          const query = strings.join('?')
          queries += 1
          if (query.includes('FROM newsletter_campaigns')) {
            return [{ id: campaignId, status: 'draft', audience }]
          }
          if (query.includes(audience === 'customers' ? 'FROM users u' : 'FROM newsletter_subscribers')) {
            assert.equal(values.at(-1), 2001, 'Fetch one past the inline cap, never silently truncate')
            return Array.from({ length: 2001 }, (_, id) => ({ id, email: `user${id}@example.test` }))
          }
          assert.fail(`Must not mutate an over-cap campaign: ${query}`)
        },
      },
    })
    const response = await route.POST(new Request('https://example.test'), {
      params: Promise.resolve({ id: campaignId }),
    })
    assert.equal(response.status, 422)
    assert.match((await response.json()).error, /more than 2000 recipients/)
    assert.equal(queries, 2)
  })
}

test('retry skips delivered addresses and reports delivery-log lifetime totals', async () => {
  const sent: string[] = []
  const route = loadRoute(sendRoute, {
    '@/lib/auth': { requireAdmin: async () => undefined },
    '@/lib/email': { sendNewsletterCampaign: async ({ to }: { to: string }) => { sent.push(to); return true } },
    '@/lib/db': {
      sql: async (strings: TemplateStringsArray, ...values: unknown[]) => {
        const query = strings.join('?')
        if (query.includes('FROM newsletter_campaigns')) {
          return [{ id: campaignId, status: 'failed', audience: 'customers', subject: 'Test', body_html: 'Test' }]
        }
        if (query.includes('FROM users u')) return [{ email: 'delivered@example.test' }, { email: 'retry@example.test' }]
        if (query.includes('SELECT lower(email)')) return [{ email: 'delivered@example.test' }]
        if (query.includes('COUNT(*) FILTER')) return [{ sent_count: 2, failed_count: 0 }]
        if (query.includes('INSERT INTO newsletter_campaign_logs')) {
          assert.equal(values[2], 'retry@example.test')
          return []
        }
        if (query.includes('UPDATE newsletter_campaign_logs') || query.includes('UPDATE newsletter_campaigns')) return []
        assert.fail(`Unexpected SQL: ${query}`)
      },
    },
  })
  const response = await route.POST(new Request('https://example.test'), { params: Promise.resolve({ id: campaignId }) })
  assert.equal(response.status, 200)
  assert.deepEqual(sent, ['retry@example.test'])
  assert.deepEqual(await response.json(), { ok: true, recipientCount: 2, sentCount: 2, failedCount: 0 })
})

test('wallet update preserves main notification sync alongside promotional opt-out sync', async () => {
  const queries: string[] = []
  const route = loadRoute(walletRoute, {
    '@/lib/auth': { getCurrentUser: async () => ({ id: campaignId }) },
    '@/lib/wallet': {
      updateWalletSettings: async (_id: string, updates: Record<string, unknown>) => {
        assert.deepEqual(JSON.parse(JSON.stringify(updates)), {
          push_notifications: false, email_notifications: false, promotional_emails: false,
        })
        return updates
      },
    },
    '@/lib/db': {
      sql: async (strings: TemplateStringsArray, ...values: unknown[]) => {
        const query = strings.join('?')
        queries.push(query)
        if (query.includes('INSERT INTO user_preferences')) assert.deepEqual(values, [campaignId, false, false])
        else if (query.includes('INSERT INTO notification_preferences')) assert.deepEqual(values, [campaignId, false, false])
        else assert.match(query, /CREATE TABLE IF NOT EXISTS notification_preferences/)
        return []
      },
    },
  })
  const response = await route.PUT(new Request('https://example.test', {
    method: 'PUT', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ push_notifications: false, email_notifications: false, promotional_emails: false, is_admin: true }),
  }))
  assert.equal(response.status, 200)
  assert.equal(queries.filter(query => query.includes('INSERT INTO user_preferences')).length, 1)
  assert.equal(queries.filter(query => query.includes('INSERT INTO notification_preferences')).length, 1)
})

test('runner-discoverable migration adds both broadcast columns idempotently with compatible defaults', () => {
  const scripts = readdirSync(resolve('scripts'))
  const migration = '730-newsletter-broadcast-all-users.sql'
  assert.ok(scripts.includes(migration), 'Broadcast migration must be a .sql file, not only an .mjs script')
  const sql = readFileSync(resolve('scripts', migration), 'utf8').replace(/--[^\n]*/g, '')
  assert.match(sql, /ALTER TABLE newsletter_campaigns\s+ADD COLUMN IF NOT EXISTS audience VARCHAR\(20\) NOT NULL DEFAULT 'subscribers'/i)
  assert.match(sql, /ALTER TABLE user_preferences\s+ADD COLUMN IF NOT EXISTS notification_promotions BOOLEAN DEFAULT TRUE/i)
  assert.doesNotMatch(sql, /\b(DROP|TRUNCATE)\b/i)
  assert.match(sql, /CREATE TABLE IF NOT EXISTS user_preferences[\s\S]*?UNIQUE/i)
  assert.ok(migration > '720-derma-saas.sql', 'Broadcast migration follows the previous numbered migration')
})
