import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as React from 'react'
import * as jsx from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from './helpers/route-module'

const PAGE = 'app/dashboard/support/[ticketId]/page.tsx'

function render(ticket = {}) {
  let index = 0
  const user = { id: 'u', firstName: 'Amara', lastName: 'Example', email: 'a@example.test' }
  const states = [false, user, {
    id: 42, ticket_id: 'DS-2026-0042', category: 'treatment', subject: 'Treatment aftercare',
    message: 'My original request', status: 'open', priority: 'medium',
    created_at: '2026-12-26T10:30:00Z', updated_at: '2026-12-26T10:30:00Z', responses: [], ...ticket,
  }]
  const Empty = () => null
  const stubs: Record<string, unknown> = {
    react: {
      ...React,
      useState: (initial: unknown) => [index < states.length ? states[index++] : (index++, initial), () => {}],
      useEffect: () => {},
      useRef: (current: unknown) => ({ current }),
    },
    'react/jsx-runtime': jsx,
    'next/link': { default: ({ children, ...props }: any) => <a {...props}>{children}</a> },
    'next/navigation': { useParams: () => ({ ticketId: 'DS-2026-0042' }), useRouter: () => ({ push() {}, replace() {} }) },
    'lucide-react': new Proxy({}, { get: () => Empty }),
    '@/components/layout/header': { default: Empty },
    '@/components/layout/footer': { default: Empty },
    '@/lib/notification-sound': { playSound() {} },
    '@/lib/admin-avatars': { resolveAdminAvatar: () => null, STAFF_DEFAULT_AVATAR: '/staff.jpg' },
    '@/lib/auth-cache': { clearCachedUser() {} },
    '@/components/support/ticket-review-prompt': { TicketReviewPrompt: () => <div>Review prompt</div> },
    '@/components/shared/attachment-list': { AttachmentList: Empty },
    '@/components/shared/attachment-composer': { AttachmentComposer: Empty },
    '@/components/shared/user-avatar': { UserAvatar: Empty },
  }
  for (const name of ['membership/membership-ornaments', 'support/ticket-ornaments', 'support/ticket-case']) {
    stubs[`@/components/${name}`] = load(`components/${name}.tsx`, stubs)
  }
  return renderToStaticMarkup(load(PAGE, stubs).default())
}

for (const [status, headline, label] of [
  ['open', 'got your ticket', 'Open'], ['in_progress', 'Working on it now', 'In progress'],
  ['resolved', 'All sorted', 'Resolved'], ['closed', 'This ticket is closed', 'Closed'],
]) {
  test(`customer sees where a ${status} ticket stands and what they can do`, () => {
    const html = render({ status })
    assert.ok(html.includes(headline))
    const current = html.match(/<li aria-current="step"[^>]*>([\s\S]*?)<\/li>/)
    assert.equal(current?.[1].replace(/<[^>]+>/g, ''), label)
    const ended = status === 'resolved' || status === 'closed'
    assert.equal(html.includes('Review prompt'), ended)
    assert.equal(html.includes('Open a new ticket'), ended)
    assert.equal(html.includes('id="ticket-reply"'), !ended)
    assert.ok(html.includes(ended ? 'without a written reply' : 'typically responds within'))
  })
}

test('a priority set by the team ("normal") does not break the customer page', () => {
  assert.match(render({ priority: 'normal' }), />Normal</)
  assert.match(render({ priority: 'medium' }), />Normal</)
  assert.match(render({ priority: 'urgent' }), />Urgent</)
})

test('customer sees the subject, reference, category, own message and both sides of the thread', () => {
  const at = '2026-12-26T11:00:00Z'
  const html = render({ responses: [
    { id: 1, is_staff: true, staff_name: 'Ada Example', message: 'Team answer', created_at: at },
    { id: 2, is_staff: false, message: 'Customer answer', created_at: at },
  ] })
  assert.match(html, /<h1[^>]*>Treatment aftercare<\/h1>/)
  for (const text of ['DS-2026-0042', 'Treatment Questions', 'My original request', 'Team answer', 'Customer answer', 'Ada Example', 'Dermaspace team']) {
    assert.ok(html.includes(text), `Missing ${text}`)
  }
})

test('ticket pages use brand plum, its tints, white and grey only, flat', () => {
  for (const file of [
    PAGE, 'app/admin/complaints/[id]/page.tsx', 'app/staff/complaints/[id]/page.tsx',
    'components/support/ticket-review-prompt.tsx', 'components/support/ticket-case.tsx', 'components/support/ticket-ornaments.tsx',
  ]) {
    const source = readFileSync(file, 'utf8')
    assert.doesNotMatch(source, /-(?:red|rose|pink|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia)-\d/, file)
    assert.doesNotMatch(source, /bg-gradient|shadow-|drop-shadow|\b(?:Sparkles?|Zap)\b/, file)
  }
})
