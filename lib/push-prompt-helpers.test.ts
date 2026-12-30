import test from 'node:test'
import assert from 'node:assert/strict'
import {
  PUSH_PROMPT_SNOOZE_MS,
  detectPushPromptMode,
  evaluatePushPromptEligibility,
  isPushPromptRouteAllowed,
  isPushPromptSnoozed,
  pushPromptSnoozeKey,
  resolvePushPromptTiming,
  shouldEnablePushPrompt,
  urlBase64ToUint8Array,
} from './push-prompt-helpers'

test('isPushPromptRouteAllowed allows public & customer dashboard routes', () => {
  assert.equal(isPushPromptRouteAllowed('/'), true)
  assert.equal(isPushPromptRouteAllowed('/services'), true)
  assert.equal(isPushPromptRouteAllowed('/dashboard'), true)
  assert.equal(isPushPromptRouteAllowed('/dashboard/bookings?tab=upcoming'), true)
  assert.equal(isPushPromptRouteAllowed('/staffing'), true)
})

test('isPushPromptRouteAllowed blocks admin, staff, auth, and status routes', () => {
  assert.equal(isPushPromptRouteAllowed('/admin'), false)
  assert.equal(isPushPromptRouteAllowed('/admin/broadcast'), false)
  assert.equal(isPushPromptRouteAllowed('/staff'), false)
  assert.equal(isPushPromptRouteAllowed('/staff/queue'), false)
  assert.equal(isPushPromptRouteAllowed('/signin'), false)
  assert.equal(isPushPromptRouteAllowed('/signup'), false)
  assert.equal(isPushPromptRouteAllowed('/appeal'), false)
  assert.equal(isPushPromptRouteAllowed('/offline'), false)
  assert.equal(isPushPromptRouteAllowed('/maintenance'), false)
  assert.equal(isPushPromptRouteAllowed('/dashboard/settings?section=notifications'), false)
})

test('shouldEnablePushPrompt respects auth state, feature flag, route, and operator role', () => {
  assert.equal(
    shouldEnablePushPrompt({
      pathname: '/',
      isSignedIn: false,
      role: null,
      pushFlagEnabled: true,
    }),
    false,
  )
  assert.equal(
    shouldEnablePushPrompt({
      pathname: '/services',
      isSignedIn: false,
      role: 'user',
      pushFlagEnabled: true,
    }),
    false,
  )
  assert.equal(
    shouldEnablePushPrompt({
      pathname: '/',
      isSignedIn: true,
      role: null,
      pushFlagEnabled: true,
    }),
    true,
  )
  assert.equal(
    shouldEnablePushPrompt({
      pathname: '/services',
      isSignedIn: true,
      role: 'user',
      pushFlagEnabled: true,
    }),
    true,
  )
  assert.equal(
    shouldEnablePushPrompt({
      pathname: '/',
      isSignedIn: true,
      role: 'admin',
      pushFlagEnabled: true,
    }),
    false,
  )
  assert.equal(
    shouldEnablePushPrompt({
      pathname: '/',
      isSignedIn: true,
      role: 'staff',
      pushFlagEnabled: true,
    }),
    false,
  )
  assert.equal(
    shouldEnablePushPrompt({
      pathname: '/admin',
      isSignedIn: true,
      role: 'user',
      pushFlagEnabled: true,
    }),
    false,
  )
  assert.equal(
    shouldEnablePushPrompt({
      pathname: '/',
      isSignedIn: true,
      role: 'user',
      pushFlagEnabled: false,
    }),
    false,
  )
})

test('evaluatePushPromptEligibility allows signed-in user with default permission even without VAPID key configured', () => {
  const res = evaluatePushPromptEligibility({
    mode: 'browser' as const,
    isSignedIn: true,
    originAllowed: true,
    isPreviewHost: false,
    enabled: true,
    permission: 'default',
    snoozed: false,
    accountPushOff: false,
    previewBlockedByApi: false,
    vapidPublicKey: null,
  })
  assert.equal(res.show, true)
  assert.equal(res.reason, 'eligible')
  assert.equal(res.canWebPushSubscribe, false)
})

test('evaluatePushPromptEligibility marks canWebPushSubscribe true when signed-in and VAPID key is present', () => {
  const res = evaluatePushPromptEligibility({
    mode: 'browser' as const,
    isSignedIn: true,
    originAllowed: true,
    isPreviewHost: false,
    enabled: true,
    permission: 'default',
    snoozed: false,
    accountPushOff: false,
    previewBlockedByApi: false,
    vapidPublicKey: 'BEl62iUYgUivxIkv69yViEuiBIa',
  })
  assert.equal(res.show, true)
  assert.equal(res.reason, 'eligible')
  assert.equal(res.canWebPushSubscribe, true)
})

test('evaluatePushPromptEligibility blocks unauthenticated, preview, unsupported, granted, denied, snoozed, or opted out', () => {
  const base = {
    mode: 'browser' as const,
    isSignedIn: true,
    originAllowed: true,
    isPreviewHost: false,
    enabled: true,
    permission: 'default' as const,
    snoozed: false,
    accountPushOff: false,
    previewBlockedByApi: false,
    vapidPublicKey: 'key',
  }

  const unauth = evaluatePushPromptEligibility({ ...base, isSignedIn: false })
  assert.equal(unauth.show, false)
  assert.equal(unauth.reason, 'unauthenticated')
  assert.equal(unauth.canWebPushSubscribe, false)

  assert.equal(
    evaluatePushPromptEligibility({ ...base, isPreviewHost: true }).show,
    false,
  )
  assert.equal(
    evaluatePushPromptEligibility({ ...base, previewBlockedByApi: true }).show,
    false,
  )
  assert.equal(
    evaluatePushPromptEligibility({ ...base, permission: 'granted' }).reason,
    'already-granted',
  )
  assert.equal(
    evaluatePushPromptEligibility({ ...base, permission: 'denied' }).reason,
    'denied',
  )
  assert.equal(evaluatePushPromptEligibility({ ...base, snoozed: true }).reason, 'snoozed')
  assert.equal(evaluatePushPromptEligibility({ ...base, accountPushOff: true }).reason, 'account-push-off')
  assert.equal(evaluatePushPromptEligibility({ ...base, mode: 'unsupported' }).reason, 'unsupported')
})

test('iPhone and iPad customers get the Home Screen steps even though the browser has no permission to read', () => {
  const res = evaluatePushPromptEligibility({
    mode: 'ios-install', isSignedIn: true, originAllowed: true, isPreviewHost: false, enabled: true,
    permission: 'unsupported', snoozed: false, accountPushOff: false, previewBlockedByApi: false, vapidPublicKey: 'key',
  })
  assert.equal(res.show, true)
  assert.equal(res.canWebPushSubscribe, false)
})

test('detectPushPromptMode tells apart browsers that can ask, need installing, or can do neither', () => {
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1'
  const mode = (over: Partial<Parameters<typeof detectPushPromptMode>[0]>) =>
    detectPushPromptMode({ hasPushApis: false, userAgent: iphone, maxTouchPoints: 5, standalone: false, ...over })
  assert.equal(mode({ hasPushApis: true, standalone: true }), 'browser')
  assert.equal(mode({}), 'ios-install')
  assert.equal(mode({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15' }), 'ios-install') // iPad
  assert.equal(mode({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', maxTouchPoints: 0 }), 'unsupported') // Mac
  assert.equal(mode({ standalone: true }), 'unsupported')
  assert.equal(mode({ userAgent: iphone.replace('17_5', '16_3') }), 'unsupported')
  assert.equal(mode({ userAgent: `${iphone} Instagram 300.0` }), 'unsupported')
  assert.equal(mode({ userAgent: 'Mozilla/5.0 (Linux; Android 14; wv) Chrome/120 Mobile' }), 'unsupported')
})

test('a snooze belongs to one customer, expires, and ignores the old permanent flag', () => {
  const now = 1_800_000_000_000
  assert.notEqual(pushPromptSnoozeKey('ada'), pushPromptSnoozeKey('tomi'))
  assert.equal(isPushPromptSnoozed(String(now + PUSH_PROMPT_SNOOZE_MS.later), now), true)
  assert.equal(isPushPromptSnoozed(String(now + PUSH_PROMPT_SNOOZE_MS.later), now + PUSH_PROMPT_SNOOZE_MS.later), false)
  assert.equal(isPushPromptSnoozed(null, now), false)
  assert.equal(isPushPromptSnoozed('1', now), false)
  assert.equal(isPushPromptSnoozed(String(now * 10), now), false)
})

test('resolvePushPromptTiming shifts mobile and desktop offsets cleanly when settled', () => {
  const settled = resolvePushPromptTiming(true)
  const unsettled = resolvePushPromptTiming(false)
  assert.equal(settled.mobileBottomClass, 'bottom-[92px]')
  assert.equal(settled.desktopBottomClass, 'md:bottom-[68px]')
  assert.equal(unsettled.mobileBottomClass, 'bottom-[164px]')
  assert.equal(unsettled.desktopBottomClass, 'md:bottom-[104px]')
  assert.ok(settled.delayMs <= unsettled.delayMs)
})

test('urlBase64ToUint8Array decodes URL-safe base64 cleanly', () => {
  const bytes = urlBase64ToUint8Array('SGVsbG8td29ybGRf')
  assert.equal(bytes.length, 12)
  assert.equal(String.fromCharCode(...bytes), 'Hello-world_')
  const urlSafeBytes = urlBase64ToUint8Array('-_8')
  assert.deepEqual(Array.from(urlSafeBytes), [0xfb, 0xff])
})
