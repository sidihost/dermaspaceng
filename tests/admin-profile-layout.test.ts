import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'

const client = readFileSync('app/admin/users/[userId]/page.tsx', 'utf8')
const staff = readFileSync('app/admin/staff/[userId]/page.tsx', 'utf8')
const styles = readFileSync('components/admin/profile-details.module.css', 'utf8')

test('client everyday actions precede an accessible native disclosure', () => {
  const actions = client.slice(client.indexOf('{/* Daily actions'), client.indexOf('{/*\n          Cross-product'))
  const disclosure = actions.indexOf('<details')
  assert.ok(disclosure > actions.indexOf('Edit profile'))
  assert.ok(disclosure > actions.indexOf('Email client'))
  assert.match(actions, /<summary>More actions/)
  for (const label of ['Send birthday email', 'Resend verification', 'Login as client', 'Suspend', 'Reactivate', 'Promote to staff', 'Promote to admin', 'Revoke staff', 'Restore client', 'Archive client']) {
    assert.ok(actions.indexOf(label) > disclosure, `${label} is retained inside More actions`)
  }
  assert.match(actions, /onClick=\{\(\) => openEdit\(user\)\}/)
  assert.match(actions, /onClick=\{handleResendVerification\}/)
  assert.match(actions, /setArchivePrompt\(true\)/)
  assert.match(actions, /setSuspendPrompt\(true\)/)
})

test('staff identity is the main heading and access controls retain safeguards', () => {
  assert.match(staff, /<h1[^>]*>\s*\{fullName\}\s*<\/h1>/)
  assert.match(staff, /aria-label="Back to staff"/)
  assert.match(staff, /Account access/)
  assert.match(staff, /disabled=\{acting \|\| user\.is_super_admin\}/)
  for (const action of ['toggle_active', 'change_role', 'service_perm']) {
    assert.ok(staff.includes(`action: '${action}'`))
  }
})

test('detail-page controls have touch targets and keyboard focus without decorative effects', () => {
  assert.match(styles, /min-height: 44px/)
  assert.doesNotMatch(client, /overflow-hidden\//)
  assert.match(styles, /:focus-visible/)
  assert.match(styles, /@media \(max-width: 639px\)/)
  assert.doesNotMatch(styles, /box-shadow|gradient/)
  for (const source of [client, staff]) {
    assert.doesNotMatch(source, /<(?:Sparkles|Zap)\b|bg-gradient-|shadow-(?:sm|md|lg|xl)/)
  }
})


test('both profile contact emails wrap in full instead of truncating', () => {
  for (const source of [client, staff]) {
    const email = source.slice(source.indexOf('href={`mailto:${user.email}`}'), source.indexOf('</a>', source.indexOf('href={`mailto:${user.email}`}')))
    assert.doesNotMatch(email, /truncate|line-clamp|max-w-\[260px\]/)
    assert.match(email, /overflow-wrap:anywhere/)
    assert.match(email, /min-w-0/)
  }
  assert.match(styles, /overflow-wrap: anywhere/)
  assert.match(styles, /white-space: normal/)
})
