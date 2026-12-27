import test from 'node:test'
import assert from 'node:assert/strict'
import * as React from 'react'
import * as jsx from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from './helpers/route-module'

const complaint = {
  id: 42, name: 'Amara Example', email: 'amara@example.test',
  phone: '+2348000000042', subject: 'Treatment aftercare', message: 'My original request',
  status: 'open', priority: 'normal', category: 'Aftercare',
  assigned_first_name: 'Ada', assigned_last_name: 'Example',
  created_at: '2026-12-26T10:30:00Z', resolved_at: '2026-12-27T11:00:00Z',
  source: 'complaint', ticket_id: null,
}

/** The page with its real ticket components; only leaves and hooks are stubbed. */
export function render(overrides = {}, role = 'admin', replies: unknown[] = [], loading = false, error = '', page = 'admin') {
  let index = 0
  const states = [{ ...complaint, ...overrides }, replies, loading, error]
  const Icon = () => null
  const stubs: Record<string, unknown> = {
    react: {
      ...React,
      useState: (initial: unknown) => [index < states.length ? states[index++] : (index++, initial), () => {}],
      useEffect: () => {},
      useCallback: (fn: unknown) => fn,
    },
    'react/jsx-runtime': jsx,
    'next/link': { default: ({ children, ...props }: any) => <a {...props}>{children}</a> },
    'next/navigation': {
      useParams: () => ({ id: '42' }), useRouter: () => ({ push() {} }),
      useSearchParams: () => new URLSearchParams(),
    },
    'lucide-react': new Proxy({}, { get: () => Icon }),
    '@/components/admin/reply-composer': { default: () => <textarea aria-label="Reply composer" /> },
    '@/components/admin/confirm-dialog': { ConfirmDialog: () => null },
    '@/hooks/use-auth': { useAuth: () => ({ user: { id: 'me', role, firstName: 'Ada' } }) },
    '@/components/shared/notify': { useNotify: () => ({ success() {}, error() {} }) },
    '@/components/shared/user-avatar': { UserAvatar: ({ avatarUrl, fallback, imgClassName }: any) => avatarUrl
      ? <img src={avatarUrl} className={imgClassName} alt="" />
      : <span data-avatar="">{fallback}</span> },
  }
  for (const name of ['membership/membership-ornaments', 'support/ticket-ornaments', 'support/ticket-case']) {
    stubs[`@/components/${name}`] = load(`components/${name}.tsx`, stubs)
  }
  return renderToStaticMarkup(load(`app/${page}/complaints/[id]/page.tsx`, stubs).default())
}

/** Labels of the pressed status and priority buttons, in order. */
const pressed = (html: string) =>
  [...html.matchAll(/<button[^>]*aria-pressed="true"[^>]*>([\s\S]*?)<\/button>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''))

test('complaint details retain every workflow and contact action', () => {
  const html = render()
  assert.match(html, /<h1[^>]*>Treatment aftercare<\/h1>/)
  for (const label of ['Original request', 'Conversation', 'Status', 'Priority', 'Open', 'In progress', 'Resolved', 'Closed', 'Low', 'Normal', 'High', 'Urgent', 'Copy request message', 'Copy email', 'Copy phone', 'Assigned to', 'Ada Example', 'Complaint #42', 'Reply composer', 'Delete']) {
    assert.ok(html.includes(label), `Missing ${label}`)
  }
  assert.match(html, /href="mailto:amara@example.test"/)
  assert.match(html, /href="tel:\+2348000000042"/)
  assert.doesNotMatch(html, /<a\b[^>]*>(?:(?!<\/a>)[\s\S])*<button/)
  assert.match(html, /aria-pressed="true"/)
})

test('tickets keep their source label and reference, with a missing-subject fallback', () => {
  const html = render({ source: 'ticket', ticket_id: 'DS-2026-0042', subject: null })
  assert.match(html, /Support ticket/)
  assert.match(html, /DS-2026-0042/)
  assert.match(html, /<h1[^>]*>Support enquiry<\/h1>/)
})

test('customer, staff aliases and private notes remain distinguishable', () => {
  const base = { created_at: '2026-12-26T11:00:00Z', staff_first_name: null, staff_last_name: null }
  for (const page of ['admin', 'staff']) {
  const html = render({}, 'staff', [
    { ...base, id: '1', is_staff: false, is_internal: false, message: 'Customer response', customer_first_name: 'Amara' },
    { ...base, id: '2', is_staff: true, is_internal: false, message: 'Staff response', staff_first_name: 'Ada', sender_display_name: 'Care team' },
    { ...base, id: '3', is_staff: true, is_internal: true, message: 'Private advice', staff_first_name: 'Ada' },
  ])
  for (const text of ['Customer response', 'Staff response', 'Private advice', 'sent as Care team', 'Internal']) assert.ok(html.includes(text))
  assert.doesNotMatch(html, />Delete</)
  }
})

test('optional contact fields and complaint subject fall back without breaking rendering', () => {
  const html = render({ phone: null, subject: null, category: null, assigned_first_name: null, resolved_at: null })
  assert.match(html, /Customer message/)
  assert.doesNotMatch(html, /href="tel:/)
  assert.match(html, /No replies yet/)
})

test('loading does not expose stale controls and API errors keep the return-to-inbox action', () => {
  const loading = render({}, 'admin', [], true)
  assert.doesNotMatch(loading, /Manage request|My original request|>Delete</)
  const error = render({}, 'admin', [], false, 'Complaint not found')
  assert.match(error, /Unable to load/)
  assert.match(error, /Complaint not found/)
  assert.match(error, /Back to inbox/)
  assert.doesNotMatch(error, /Manage request/)
})

test('empty optional strings use the same fallbacks as nullable values', () => {
  const html = render({ name: '', phone: '', subject: '', category: '', customer_avatar_url: '', assigned_first_name: '' })
  assert.match(html, /Customer message/)
  assert.doesNotMatch(html, /href="tel:/)
  assert.match(html, /data-avatar/)
})

test('customer initials are centred in the seal; photos keep their full-size cover contract', () => {
  const html = render({ customer_avatar_url: null })
  assert.match(html, /items-center justify-center[^"]*text-\[var\(--derma-purple\)\]"><span data-avatar="">AE<\/span>/)
  const photo = render({ customer_avatar_url: '/avatars/f1.jpg' })
  assert.match(photo, /<img src="\/avatars\/f1.jpg" class="h-full w-full object-cover"/)
})

test('exactly one status and one priority are pressed; a customer-filed "medium" shows as Normal', () => {
  for (const page of ['admin', 'staff']) {
    assert.deepEqual(pressed(render({ status: 'in_progress', priority: 'urgent' }, page, [], false, '', page)), ['In progress', 'Urgent'])
    assert.deepEqual(pressed(render({ priority: 'medium' }, page, [], false, '', page)), ['Open', 'Normal'])
  }
})

test('staff can take an unassigned complaint, but not a ticket or one that is already theirs', () => {
  const staff = (overrides: object) => render(overrides, 'staff', [], false, '', 'staff')
  assert.match(staff({ assigned_to: null }), /Assign to me/)
  const theirs = staff({ assigned_to: 'someone' })
  assert.match(theirs, /Assign to me/)
  assert.match(theirs, /Assigned to Ada Example/)
  const mine = staff({ assigned_to: 'me' })
  assert.match(mine, /Assigned to you/)
  assert.doesNotMatch(mine, /Assign to me/)
  assert.doesNotMatch(staff({ source: 'ticket', assigned_to: null }), /Assign to me/)
})

for (const [status, label] of [['open', 'Open'], ['in_progress', 'In progress'], ['resolved', 'Resolved'], ['closed', 'Closed']]) {
  test(`header uses the same ${label} label as the workflow controls`, () => {
    const html = render({ status })
    const header = html.slice(0, html.indexOf('<h1'))
    assert.ok(header.includes(`${label}</span>`), header)
  })
}

for (const source of ['complaint', 'ticket']) {
  test(`${source} fixture matches the real detail route response envelope and nullable metadata`, async () => {
    const queries: string[] = []
    const row = {
      ...complaint, phone: null, category: null,
      assigned_to: null, assigned_first_name: null, assigned_last_name: null,
      customer_avatar_url: null, customer_role: null, customer_gender: null,
      ticket_id: source === 'ticket' ? 'DS-2026-0042' : null,
    }
    const mod = load('app/api/admin/complaints/[id]/route.ts', {
      'next/server': { NextResponse: { json: (data: unknown, init?: { status: number }) => ({ data, status: init?.status ?? 200 }) } },
      '@/lib/db': { sql: async (parts: TemplateStringsArray) => { queries.push(parts.join('?')); return [row] } },
      '@/lib/auth': { requireAdminOrStaff: async () => ({ role: 'admin' }) },
      '@/lib/stats-cache': { invalidateAfterQueueWrite() {} },
    })
    const response = await mod.GET({ nextUrl: new URL(`http://localhost/api/admin/complaints/42?source=${source}`) }, { params: Promise.resolve({ id: '42' }) })
    assert.equal(response.status, 200)
    assert.equal(response.data.complaint.source, source)
    assert.equal(response.data.complaint.customer_avatar_url, null)
    assert.equal(response.data.complaint.phone, null)
    assert.equal(response.data.complaint.ticket_id, source === 'ticket' ? 'DS-2026-0042' : null)
    assert.ok(queries[0].includes(source === 'ticket' ? 'FROM support_tickets' : 'FROM contact_messages'))
    if (source === 'ticket') {
      assert.equal(response.data.complaint.assigned_first_name, null)
      assert.equal(response.data.complaint.resolved_at, null)
    }
  })
}

test('real detail route returns the not-found error shape used by the page', async () => {
  const mod = load('app/api/admin/complaints/[id]/route.ts', {
    'next/server': { NextResponse: { json: (data: unknown, init?: { status: number }) => ({ data, status: init?.status ?? 200 }) } },
    '@/lib/db': { sql: async () => [] },
    '@/lib/auth': { requireAdminOrStaff: async () => ({ role: 'admin' }) },
    '@/lib/stats-cache': { invalidateAfterQueueWrite() {} },
  })
  const response = await mod.GET({ nextUrl: new URL('http://localhost/api/admin/complaints/42') }, { params: Promise.resolve({ id: '42' }) })
  assert.equal(response.status, 404)
  assert.equal(response.data.error, 'Complaint not found')
})
