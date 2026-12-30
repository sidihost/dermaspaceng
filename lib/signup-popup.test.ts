import test from 'node:test'
import assert from 'node:assert/strict'
import { DISMISS_COOLDOWN_MS, SHOW_COOLDOWN_MS } from './newsletter-popup'
import { isSignupPopupSuppressedPath, shouldShowSignupPopup, signupScrollProgress } from './signup-popup'

const now = 1_800_000_000_000
const eligible = {
  pathname: '/services', enabled: true, authLoading: false, signedIn: false,
  cookiesSettled: true, pageVisible: true, interrupted: false,
  elapsedMs: 45_000, scrollProgress: 0.5, shownInSession: false,
  dismissedAt: null, lastShownAt: null, now,
}

test('requires BOTH 45 seconds on site and halfway down a scrollable page', () => {
  assert.equal(shouldShowSignupPopup(eligible), true)
  for (const patch of [
    { elapsedMs: 44_999 }, { scrollProgress: 0.499 }, { elapsedMs: NaN }, { scrollProgress: NaN },
    { elapsedMs: 90_000, scrollProgress: 0 }, { elapsedMs: 0, scrollProgress: 1 },
  ]) assert.equal(shouldShowSignupPopup({ ...eligible, ...patch }), false)
  assert.equal(signupScrollProgress(500, 1800, 800), 0.5)
  assert.equal(signupScrollProgress(0, 800, 800), 0)
  assert.equal(signupScrollProgress(20, 700, 800), 0)
  assert.equal(signupScrollProgress(-20, 1800, 800), 0)
  assert.equal(signupScrollProgress(2000, 1800, 800), 1)
})

test('never interrupts auth loading, signed-in users, consent, other dialogs, or a hidden page', () => {
  for (const patch of [
    { enabled: false }, { authLoading: true }, { signedIn: true }, { cookiesSettled: false },
    { pageVisible: false }, { interrupted: true }, { shownInSession: true },
  ]) assert.equal(shouldShowSignupPopup({ ...eligible, ...patch }), false, JSON.stringify(patch))
})

test('keeps auth, booking, payment, consultations and private routes quiet', () => {
  for (const pathname of [
    null, '', '/signup', '/signin', '/reset-password/token', '/verify-email', '/dashboard',
    '/admin/users', '/staff', '/booking', '/booking/abc', '/membership/checkout',
    '/gift-cards/checkout', '/continue-payment', '/consultation', '/free-consultation/success',
    '/blocked', '/maintenance', '/offline', '/survey', '/BOOKING/abc',
  ]) {
    assert.equal(isSignupPopupSuppressedPath(pathname), true, String(pathname))
    assert.equal(shouldShowSignupPopup({ ...eligible, pathname }), false)
  }
  for (const pathname of ['/', '/services', '/packages', '/blog/skin', '/about', '/booking-tips']) {
    assert.equal(isSignupPopupSuppressedPath(pathname), false, pathname)
  }
})

test('honours 14-day dismissal and 24-hour display cooldowns, including exact boundaries', () => {
  assert.equal(shouldShowSignupPopup({ ...eligible, dismissedAt: now - DISMISS_COOLDOWN_MS + 1 }), false)
  assert.equal(shouldShowSignupPopup({ ...eligible, dismissedAt: now - DISMISS_COOLDOWN_MS }), true)
  assert.equal(shouldShowSignupPopup({ ...eligible, lastShownAt: now - SHOW_COOLDOWN_MS + 1 }), false)
  assert.equal(shouldShowSignupPopup({ ...eligible, lastShownAt: now - SHOW_COOLDOWN_MS }), true)
  assert.equal(shouldShowSignupPopup({ ...eligible, dismissedAt: now + 1 }), false)
  assert.equal(shouldShowSignupPopup({ ...eligible, dismissedAt: NaN }), true)
})
