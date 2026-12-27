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

function render(overrides = {}, role = 'admin', replies: unknown[] = []) {
  let index = 0
  const states = [{ ...complaint, ...overrides }, replies, false]
  const Icon = () => null
  const mod = load('app/admin/complaints/[id]/page.tsx', {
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
    '@/hooks/use-auth': { useAuth: () => ({ user: { role, firstName: 'Ada' } }) },
    '@/components/shared/notify': { useNotify: () => ({ success() {}, error() {} }) },
    '@/components/shared/user-avatar': { UserAvatar: () => <span>Avatar</span> },
  })
  return renderToStaticMarkup(mod.default())
}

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
  const html = render({}, 'staff', [
    { ...base, id: '1', is_staff: false, is_internal: false, message: 'Customer response', customer_first_name: 'Amara' },
    { ...base, id: '2', is_staff: true, is_internal: false, message: 'Staff response', staff_first_name: 'Ada', sender_display_name: 'Care team' },
    { ...base, id: '3', is_staff: true, is_internal: true, message: 'Private advice', staff_first_name: 'Ada' },
  ])
  for (const text of ['Customer response', 'Staff response', 'Private advice', 'sent as Care team', 'Internal']) assert.ok(html.includes(text))
  assert.doesNotMatch(html, />Delete</)
})

test('optional contact fields and complaint subject fall back without breaking rendering', () => {
  const html = render({ phone: null, subject: null, category: null, assigned_first_name: null, resolved_at: null })
  assert.match(html, /Customer message/)
  assert.doesNotMatch(html, /href="tel:/)
  assert.match(html, /No replies yet/)
})
