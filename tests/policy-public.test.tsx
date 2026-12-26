import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as jsx from 'react/jsx-runtime'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from './helpers/route-module'
import { INITIAL_POLICY_DOCUMENTS } from '../lib/policy-initial'
import { CURRENT_LEGAL_VERSION, LEGAL_CARDS, formatLegalVersion } from '../lib/legal'
import { FALLBACK_LEGAL_STATE, legalDocumentHref } from '../lib/legal-current'

const required = 'policy-required'
const state = {
  version: 'policy-notify-only',
  acceptanceVersion: required,
  effectiveDate: '2027-02-01',
  summary: 'Notification only',
  requireAcceptance: false,
  acceptanceEffectiveDate: '2027-01-01',
  acceptanceSummary: 'Required changes <script>alert(1)</script>',
  acceptanceDocuments: [{
    slug: 'derma-ai-terms', title: 'Published Derma AI Terms',
    excerpt: 'The actual introduction from this published document.',
  }],
}
const policy = {
  id: 'policy-id', version: required, revision: 1, status: 'published',
  documents: INITIAL_POLICY_DOCUMENTS,
  summary: 'Published summary', effectiveDate: '2027-01-01',
  requireAcceptance: true, createdAt: '2026-12-27T00:00:00Z',
  publishedAt: '2026-12-28T00:00:00Z',
}
const notFound = () => { throw new Error('NOT_FOUND') }

function page(slug: string, published: typeof policy | null) {
  const calls: (string | undefined)[] = []
  const mod = load(`app/${slug}/page.tsx`, {
    'react/jsx-runtime': jsx,
    'next/navigation': { notFound },
    '@/lib/legal': { CURRENT_LEGAL_VERSION },
    '@/lib/policy-store': { getPublishedPolicy: async (version?: string) => { calls.push(version); return published } },
    '@/components/legal/policy-document': { default: 'published' },
    '@/components/layout/header': { default: 'header' },
    '@/components/layout/footer': { default: 'footer' },
    '@/components/legal/legal-shell': { default: 'original-shell' },
  })
  return { render: mod.default, calls }
}

// Independent check of every rendered text node in the original fallback,
// including nested subheadings, lists, inline emphasis, entities and links.
function plain(node: any): string {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(plain).join('')
  return plain(node.props.children) +
    (['p', 'li', 'h3', 'h4'].includes(node.type) ? '\n\n' : node.type === 'br' ? '\n' : '')
}

for (const slug of ['terms', 'privacy', 'derma-ai-terms']) {
  test(`${slug}: initial document contains all original copy in order`, async () => {
    const { render } = page(slug, null)
    const tree = await render()
    const shell = tree.props.children[1]
    assert.equal(shell.type, 'original-shell')
    const initial = INITIAL_POLICY_DOCUMENTS.find(doc => doc.slug === slug)!
    const expected = [
      { heading: 'Introduction', body: `${shell.props.subtitle}\n\n${plain(shell.props.intro).trim()}` },
      ...shell.props.sections.map((section: any) => ({ heading: section.title, body: plain(section.content).trim() })),
    ]
    assert.equal(initial.title, shell.props.title)
    assert.deepEqual(JSON.parse(JSON.stringify(initial.sections)), JSON.parse(JSON.stringify(expected)))
  })

  test(`${slug}: published page uses requested immutable version`, async () => {
    const { render, calls } = page(slug, policy)
    const tree = await render({ searchParams: Promise.resolve({ version: required }) })
    assert.deepEqual(calls, [required])
    assert.equal(tree.props.children[1].type, 'published')
    assert.equal(tree.props.children[1].props.document.slug, slug)
    assert.equal(tree.props.children[1].props.policy.version, required)
  })

  test(`${slug}: no version shows latest publication`, async () => {
    const { render, calls } = page(slug, policy)
    const tree = await render()
    assert.deepEqual(calls, [undefined])
    assert.equal(tree.props.children[1].type, 'published')
  })

  test(`${slug}: baseline link stays original after publishing`, async () => {
    const { render, calls } = page(slug, policy)
    const tree = await render({ searchParams: Promise.resolve({ version: CURRENT_LEGAL_VERSION }) })
    assert.equal(tree.props.children[1].type, 'original-shell')
    assert.deepEqual(calls, [])
  })

  test(`${slug}: unknown, empty and repeated explicit versions never fall back`, async () => {
    const { render } = page(slug, null)
    for (const version of ['missing', '', ['one', 'two']]) {
      await assert.rejects(render({ searchParams: Promise.resolve({ version }) }), /NOT_FOUND/)
    }
  })

  test(`${slug}: a published pack missing this document is not the original`, async () => {
    const { render } = page(slug, { ...policy, documents: [] })
    await assert.rejects(render(), /NOT_FOUND/)
  })
}

test('public body escapes HTML and preserves plain-text line boundaries', () => {
  const { PolicyBody } = load('components/legal/policy-document.tsx', {
    'react/jsx-runtime': jsx,
    './legal-shell': { default: 'shell' },
    '@/lib/legal': { formatLegalVersion },
  })
  const html = renderToStaticMarkup(PolicyBody({ body: '<script>alert(1)</script>\n\nSecond paragraph' }))
  assert.ok(html.includes('&lt;script&gt;'))
  assert.ok(!html.includes('<script>'))
  assert.ok(html.includes('\n\nSecond paragraph'))
  assert.ok(html.includes('overflow-wrap:anywhere'))
})

test('published renderer uses effective date, title and section order from stored pack', () => {
  const { default: Published } = load('components/legal/policy-document.tsx', {
    'react/jsx-runtime': jsx,
    './legal-shell': { default: 'shell' },
    '@/lib/legal': { formatLegalVersion },
  })
  const rendered = Published({ document: policy.documents[0], policy, subtitle: 'Existing subtitle' })
  assert.equal(rendered.props.title, policy.documents[0].title)
  assert.equal(rendered.props.effectiveDate, formatLegalVersion('2027-01-01'))
  assert.deepEqual(rendered.props.sections.map((s: any) => s.title), policy.documents[0].sections.map(s => s.heading))
})

test('Neon DATE decoding never turns a January 2027 publication into year 2001', async () => {
  for (const effective_date of ['2027-01-15', new Date('2027-01-15T00:00:00Z')]) {
    const row = {
      id: 'fixture', version: 'policy-fixture', revision: 1, status: 'published',
      documents: INITIAL_POLICY_DOCUMENTS, summary: 'A real update',
      effective_date, require_acceptance: true,
      created_at: '2026-12-26T12:00:00Z', published_at: '2026-12-26T13:00:00Z', publication_number: 1,
    }
    const queries: string[] = []
    const store = load('lib/policy-store.ts', {
      crypto: { randomUUID: () => 'fixture' },
      './db': { query: async (text: string) => { queries.push(text); return { rows: [row] } } },
      './legal': { CURRENT_LEGAL_VERSION },
    })
    assert.equal((await store.getPublishedPolicy()).effectiveDate, '2027-01-15')
    const current = await store.getCurrentLegalState()
    assert.equal(current.effectiveDate, '2027-01-15')
    assert.equal(current.acceptanceEffectiveDate, '2027-01-15')
    assert.ok(current.acceptanceDocuments[0].excerpt.length > 20)
    assert.ok(queries.every(q => q.includes('effective_date::text')))
  }
})

test('current legal API is uncached and keeps latest vs acceptance metadata distinct', async () => {
  const { GET, dynamic } = load('app/api/legal/current/route.ts', {
    'next/server': { NextResponse: { json: Response.json } },
    '@/lib/policy-store': { getCurrentLegalState: async () => state },
  })
  const response = await GET()
  assert.equal(dynamic, 'force-dynamic')
  assert.equal(response.headers.get('Cache-Control'), 'no-store, max-age=0')
  assert.deepEqual(await response.json(), state)
})

function acceptanceRoute(current = state) {
  const writes: { query: string; values: unknown[] }[] = []
  const { POST } = load('app/api/legal/accept/route.ts', {
    'next/server': { NextResponse: { json: Response.json } },
    'next/headers': {
      cookies: async () => ({ get: () => ({ value: 'session' }) }),
      headers: async () => new Headers(),
    },
    '@/lib/db': {
      sql: async (strings: TemplateStringsArray, ...values: unknown[]) => {
        const query = strings.join('?')
        if (query.includes('SELECT s.user_id')) return [{ user_id: 'user' }]
        writes.push({ query, values })
        return []
      },
    },
    '@/lib/policy-store': { getCurrentLegalState: async () => current },
    '@/lib/redis': { invalidateUserMe: async () => {} },
  })
  return { POST, writes }
}
const acceptRequest = (body: unknown) => new Request('https://example.test/api/legal/accept', {
  method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'application/json' },
})

test('accept rejects stale, future and invalid provided versions before any writes', async () => {
  for (const version of ['stale', 'policy-future', null, 1]) {
    const { POST, writes } = acceptanceRoute()
    const response = await POST(acceptRequest({ version }))
    assert.equal(response.status, 409)
    assert.equal(writes.length, 0)
  }
})

test('accept stamps required version, not latest notify-only publication', async () => {
  const { POST, writes } = acceptanceRoute()
  const response = await POST(acceptRequest({ surface: 'dashboard-gate', version: required }))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).version, required)
  assert.equal(writes.length, 1)
  assert.match(writes[0].query, /WITH accepted AS[\s\S]*UPDATE users[\s\S]*INSERT INTO legal_acceptance_log/)
  assert.ok(writes.every(write => write.values.includes(required)))
  assert.ok(writes.every(write => !write.values.includes(state.version)))
})

test('accept keeps legacy clients without a provided version working', async () => {
  const { POST, writes } = acceptanceRoute()
  assert.equal((await POST(acceptRequest({}))).status, 200)
  assert.equal(writes.length, 1)
})

test('accept preserves baseline behaviour before publication', async () => {
  const { POST } = acceptanceRoute(FALLBACK_LEGAL_STATE as typeof state)
  const response = await POST(acceptRequest({ version: CURRENT_LEGAL_VERSION }))
  assert.equal(response.status, 200)
  assert.equal((await response.json()).version, CURRENT_LEGAL_VERSION)
})

function gate(accepted: string | null, legalState = state) {
  return load('components/legal/legal-acceptance-gate.tsx', {
    'react/jsx-runtime': jsx,
    react: { useState: (v: unknown) => [v, () => {}], useEffect: () => {} },
    'next/navigation': { usePathname: () => '/services' },
    '@/hooks/use-auth': { useAuth: () => ({ user: { id: 'user', legalAcceptedVersion: accepted }, isLoading: false }) },
    '@/hooks/use-current-legal': { useCurrentLegalState: () => ({ legalState, isLoading: false }) },
    './legal-acceptance-modal': { LegalAcceptanceModal: 'modal' },
  }).LegalAcceptanceGate()
}

test('notify-only publication does not gate a user who accepted last required version', () => {
  assert.equal(gate(required), null)
})

test('notify-only publication still gates users missing an earlier required acceptance', () => {
  const rendered = gate(CURRENT_LEGAL_VERSION)
  assert.equal(rendered.type, 'modal')
  assert.equal(rendered.props.legalState.acceptanceVersion, required)
})

test('baseline acceptance is not invalidated by a first notify-only publication', () => {
  assert.equal(gate(CURRENT_LEGAL_VERSION, { ...state, acceptanceVersion: CURRENT_LEGAL_VERSION }), null)
})

test('modal displays actual required summary/date and immutable document links', () => {
  const { LegalAcceptanceModal } = load('components/legal/legal-acceptance-modal.tsx', {
    'react/jsx-runtime': jsx,
    react: {
      useState: (value: unknown) => [value, () => {}],
      useEffect: () => {}, useRef: () => ({ current: null }),
    },
    'next/link': { default: (props: any) => React.createElement('a', props) },
    'lucide-react': Object.fromEntries(['ArrowLeft', 'ArrowRight', 'Check', 'ExternalLink', 'Shield', 'ScrollText', 'Loader2'].map(key => [key, () => null])),
    '@/hooks/use-current-legal': { useCurrentLegalState: () => ({ legalState: state, isLoading: false, refresh: async () => {} }) },
    '@/lib/legal-current': { legalDocumentHref },
    '@/components/shared/derma-ai-mark': { DermaAIMark: () => null },
    '@/lib/legal': { LEGAL_CARDS, formatLegalVersion },
  })
  const html = renderToStaticMarkup(LegalAcceptanceModal({ inline: true, onAccepted() {} }))
  assert.ok(html.includes('Required changes &lt;script&gt;'))
  assert.ok(!html.includes('Notification only'))
  assert.ok(html.includes(formatLegalVersion(state.acceptanceEffectiveDate)))
  assert.ok(html.includes('What changed'))
  assert.ok(html.includes('The actual introduction from this published document.'))
  assert.ok(!html.includes('We never sell your data. Period.'))
  assert.ok(html.includes('Read the full document for this published version'))
  for (const card of LEGAL_CARDS) assert.ok(html.includes(`${card.href}?version=${required}`))
})

test('baseline links stay immutable even once there is a newer publication', () => {
  assert.equal(legalDocumentHref('/terms', CURRENT_LEGAL_VERSION), `/terms?version=${CURRENT_LEGAL_VERSION}`)
})

test('signup server and client resolve the same acceptanceVersion; birthday shares it', () => {
  const server = readFileSync('app/api/auth/signup/route.ts', 'utf8')
  const client = readFileSync('app/signup/page.tsx', 'utf8')
  const birthday = readFileSync('components/shared/birthday-celebration.tsx', 'utf8')
  assert.ok(server.includes('acceptedLegalVersion !== acceptanceVersion'))
  assert.ok(server.includes('legalAcceptedVersion: acceptanceVersion'))
  assert.ok(client.includes('acceptedLegalVersion: legalState.acceptanceVersion'))
  assert.ok(birthday.includes('data.user.legalAcceptedVersion !== legalState.acceptanceVersion'))
})

test('signup API rejects a stale legal review before creating any account', async () => {
  let accountCreates = 0
  const imports: Record<string, unknown> = Object.fromEntries([
    '@/lib/email', '@/lib/signup-otp', '@/lib/db', '@/lib/password-breach',
    '@/lib/auth-audit', '@/lib/stats-cache', '@/lib/notifications',
  ].map(name => [name, {}]))
  const { POST } = load('app/api/auth/signup/route.ts', {
    ...imports,
    'next/server': { NextResponse: { json: Response.json } },
    'next/headers': {},
    '@/lib/auth': { createUser: async () => { accountCreates++; throw new Error('Unexpected account creation') } },
    '@/lib/feature-flags': { isFeatureEnabled: async () => true },
    '@/lib/redis': { rateLimit: async () => ({ ok: true }) },
    '@/lib/policy-store': { getCurrentLegalState: async () => state },
    '@/lib/signup-journey': { recordSignupJourneyEvent: async () => {} },
    '@/lib/password-strength': {
      evaluatePassword: () => ({ score: 0, failedRequirements: ['PASSWORD_CHECKPOINT'] }),
    },
  })
  for (const acceptedLegalVersion of [CURRENT_LEGAL_VERSION, state.version, 'future']) {
    const response = await POST(new Request('https://example.test/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ firstName: 'Test', lastName: 'Person', email: 'test@example.test', password: 'unused', acceptedLegalVersion }),
    }))
    assert.equal(response.status, 400)
    assert.match((await response.json()).error, /review and accept/)
  }
  const response = await POST(new Request('https://example.test/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify({ firstName: 'Test', lastName: 'Person', email: 'test@example.test', password: 'unused', acceptedLegalVersion: required }),
  }))
  assert.equal((await response.json()).error, 'PASSWORD_CHECKPOINT')
  assert.equal(accountCreates, 0)
})
