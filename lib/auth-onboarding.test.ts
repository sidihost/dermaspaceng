import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getDefaultHomeForRole,
  resolvePostAuthRedirect,
  sanitizeSafeInternalPath,
} from './auth-onboarding'

test('sanitizeSafeInternalPath accepts valid relative paths and rejects open redirects', () => {
  assert.equal(sanitizeSafeInternalPath('/dashboard/bookings?tab=upcoming'), '/dashboard/bookings?tab=upcoming')
  assert.equal(sanitizeSafeInternalPath('/services#facials'), '/services#facials')
  assert.equal(sanitizeSafeInternalPath(null), '/dashboard')
  assert.equal(sanitizeSafeInternalPath('https://evil.com/phish'), '/dashboard')
  assert.equal(sanitizeSafeInternalPath('//evil.com/phish'), '/dashboard')
  assert.equal(sanitizeSafeInternalPath('/\\evil.com'), '/dashboard')
  assert.equal(sanitizeSafeInternalPath('javascript:alert(1)'), '/dashboard')
  assert.equal(sanitizeSafeInternalPath('/dashboard\nLocation: https://evil.com'), '/dashboard')
})

test('resolvePostAuthRedirect enforces /complete-profile and avoids looping to auth or logout pages', () => {
  assert.equal(
    resolvePostAuthRedirect('/dashboard/wallet', { needsProfileCompletion: true }),
    '/complete-profile',
  )
  assert.equal(
    resolvePostAuthRedirect('https://evil.com', { role: 'user', profileComplete: true }),
    '/dashboard',
  )
  assert.equal(
    resolvePostAuthRedirect('/signin?next=/foo', { role: 'user', profileComplete: true }),
    '/dashboard',
  )
  assert.equal(
    resolvePostAuthRedirect('/signin/2fa?token=abc', { role: 'user', profileComplete: true }),
    '/dashboard',
  )
  assert.equal(
    resolvePostAuthRedirect('/logout', { role: 'user', profileComplete: true }),
    '/dashboard',
  )
  assert.equal(
    resolvePostAuthRedirect('/reset-password?token=xyz', { role: 'admin' }),
    '/admin',
  )
  assert.equal(
    resolvePostAuthRedirect('/complete-profile', { role: 'user', profileComplete: true }),
    '/dashboard',
  )
  assert.equal(
    resolvePostAuthRedirect('/booking/confirm?id=12', { role: 'user', profileComplete: true }),
    '/booking/confirm?id=12',
  )
})

test('resolvePostAuthRedirect routes roles to their default console and guards unauthorized prefixes', () => {
  assert.equal(getDefaultHomeForRole('admin'), '/admin')
  assert.equal(getDefaultHomeForRole('staff'), '/staff')
  assert.equal(getDefaultHomeForRole('user'), '/dashboard')
  assert.equal(getDefaultHomeForRole(null), '/dashboard')

  // Unspecified redirect -> role home
  assert.equal(resolvePostAuthRedirect(null, { role: 'admin' }), '/admin')
  assert.equal(resolvePostAuthRedirect(undefined, { role: 'staff' }), '/staff')
  assert.equal(resolvePostAuthRedirect('', { role: 'user', profileComplete: true }), '/dashboard')

  // Customer or staff with leftover ?redirect=/admin does not bounce through /admin
  assert.equal(
    resolvePostAuthRedirect('/admin/users', { role: 'user', profileComplete: true }),
    '/dashboard',
  )
  assert.equal(resolvePostAuthRedirect('/admin/users', { role: 'staff' }), '/staff')
  assert.equal(
    resolvePostAuthRedirect('/staff/services', { role: 'user', profileComplete: true }),
    '/dashboard',
  )

  // Admin can access explicit /admin, /staff, or /dashboard destinations
  assert.equal(resolvePostAuthRedirect('/admin/bookings', { role: 'admin' }), '/admin/bookings')
  assert.equal(resolvePostAuthRedirect('/staff', { role: 'admin' }), '/staff')
  assert.equal(resolvePostAuthRedirect('/dashboard', { role: 'admin' }), '/dashboard')
})
