import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { isOnboardingGatedPath, resolvePostAuthRedirect } from './auth-onboarding'
import { stayLifetimeDays, stayLifetimeSeconds, withStaySignedInPrompt } from './stay-signed-in'

test('yes is 90 days for customers and never more than 30 for the team', () => {
  assert.equal(stayLifetimeDays('user'), 90)
  assert.equal(stayLifetimeDays(null), 90)
  assert.equal(stayLifetimeDays('staff'), 30)
  assert.equal(stayLifetimeDays('admin'), 30)
  assert.equal(stayLifetimeDays('something-new'), 30)
})

test('no is at most 24 hours for everyone', () => {
  for (const role of ['user', 'staff', 'admin']) assert.equal(stayLifetimeSeconds(false, role), 86_400)
})

test('the prompt carries the destination and is never nested', () => {
  const once = withStaySignedInPrompt('/booking?step=2&service=facial#top')
  assert.equal(once, '/signin/stay?redirect=%2Fbooking%3Fstep%3D2%26service%3Dfacial%23top')
  assert.equal(
    new URL(once, 'https://x.test').searchParams.get('redirect'),
    '/booking?step=2&service=facial#top',
  )
  assert.equal(withStaySignedInPrompt(once), once)
})

test('the prompt cannot become a destination itself, or loop', () => {
  assert.equal(
    resolvePostAuthRedirect('/signin/stay?redirect=/x', { role: 'user', profileComplete: true }),
    '/dashboard',
  )
})

test('a social account with an unfinished profile still sees the question', () => {
  assert.equal(isOnboardingGatedPath('/signin/stay'), false)
  assert.equal(isOnboardingGatedPath('/signin'), true)
  assert.equal(isOnboardingGatedPath('/signin/2fa'), true)
})

test('every sign-in method goes through the question', () => {
  for (const file of [
    'app/signin/page.tsx',
    'app/signin/2fa/page.tsx',
    'app/api/auth/google/callback/route.ts',
    'app/api/auth/microsoft/callback/route.ts',
    'app/api/auth/x/callback/route.ts',
  ]) {
    assert.match(readFileSync(file, 'utf8'), /withStaySignedInPrompt\(/, file)
  }
  // "Login as user" is not a sign-in and must never be asked.
  assert.doesNotMatch(
    readFileSync('app/api/admin/users/[userId]/impersonate/route.ts', 'utf8'),
    /StaySignedIn/,
  )
})
