/**
 * Pure policy, eligibility, and positioning helpers for the compact
 * browser notification opt-in prompt.
 *
 * Kept framework-free so every rule can be verified directly with
 * `node:test` without spinning up React or a browser.
 */

/** Old permanent, browser-wide "never ask again" flag. Only read to clear it. */
export const LEGACY_PUSH_PROMPT_DISMISS_KEY = 'dermaspace-push-prompt-dismissed'
export const COOKIE_CONSENT_STORAGE_KEY = 'ds.cookies.consent'

export const PUSH_PROMPT_EXCLUDED_PREFIXES = [
  '/admin',
  '/staff',
  '/signin',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/appeal',
  '/complete-profile',
  '/verify-email',
  '/maintenance',
  '/offline',
  '/blocked',
  // The same controls are already on this page.
  '/dashboard/settings',
] as const

const DAY_MS = 24 * 60 * 60 * 1000

/** How long each answer keeps the prompt away, for that customer on that browser. */
export const PUSH_PROMPT_SNOOZE_MS = {
  /** Closed the browser's own permission box without choosing. */
  closed: DAY_MS,
  /** Tapped "Not now". */
  later: 3 * DAY_MS,
  /** Read the iPhone / iPad steps. */
  install: 7 * DAY_MS,
} as const

/** Per customer, so one person's answer never silences the next person to sign in. */
export function pushPromptSnoozeKey(userId: string): string {
  return `ds.push-prompt.snoozed-until.${userId}`
}

export function isPushPromptSnoozed(stored: string | null | undefined, now: number): boolean {
  const until = Number(stored)
  // A value further out than the longest snooze is corrupt or from a wrong clock.
  return Number.isFinite(until) && until > now && until - now <= PUSH_PROMPT_SNOOZE_MS.install
}

/**
 * `browser`: the browser can ask. `ios-install`: iPhone and iPad only offer web
 * notifications to a site opened from the Home Screen, so show how. Anything
 * else (including in-app browsers, which can do neither) is `unsupported`.
 */
export type PushPromptMode = 'browser' | 'ios-install' | 'unsupported'

export function detectPushPromptMode(input: {
  hasPushApis: boolean
  userAgent: string
  maxTouchPoints: number
  standalone: boolean
}): PushPromptMode {
  if (input.hasPushApis) return 'browser'
  const ua = input.userAgent
  const isIos = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && input.maxTouchPoints > 1)
  if (!isIos || input.standalone) return 'unsupported'
  if (/FBAN|FBAV|Instagram|Line\/|Twitter|TikTok|musical_ly|Snapchat|LinkedInApp|GSA\//i.test(ua)) return 'unsupported'
  const version = /OS (\d+)_(\d+)/.exec(ua)
  if (version && Number(version[1]) * 100 + Number(version[2]) < 1604) return 'unsupported'
  return 'ios-install'
}

/** Reads this browser's own answer to `detectPushPromptMode`. */
export function currentPushPromptMode(): PushPromptMode {
  if (typeof window === 'undefined') return 'unsupported'
  return detectPushPromptMode({
    hasPushApis: 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window,
    userAgent: navigator.userAgent || '',
    maxTouchPoints: navigator.maxTouchPoints || 0,
    standalone:
      (navigator as Navigator & { standalone?: boolean }).standalone === true ||
      Boolean(window.matchMedia?.('(display-mode: standalone)').matches),
  })
}

export function isPushPromptRouteAllowed(
  pathname: string | null | undefined,
): boolean {
  if (!pathname) return true
  const clean = pathname.split('?')[0]
  return !PUSH_PROMPT_EXCLUDED_PREFIXES.some(
    (prefix) => clean === prefix || clean.startsWith(`${prefix}/`),
  )
}

export function shouldEnablePushPrompt(params: {
  pathname: string | null | undefined
  isSignedIn: boolean
  role?: string | null
  pushFlagEnabled: boolean
}): boolean {
  if (!params.isSignedIn) return false
  if (!isPushPromptRouteAllowed(params.pathname)) return false
  if (params.role === 'admin' || params.role === 'staff') return false
  return Boolean(params.pushFlagEnabled)
}

export interface PushEligibilityInput {
  mode: PushPromptMode
  isSignedIn: boolean
  originAllowed: boolean
  isPreviewHost: boolean
  enabled: boolean
  permission: NotificationPermission | 'unsupported'
  snoozed: boolean
  /** The customer switched push alerts off in Settings; do not nag them. */
  accountPushOff: boolean
  previewBlockedByApi: boolean
  vapidPublicKey: string | null
}

export interface PushEligibilityDecision {
  show: boolean
  reason:
    | 'eligible'
    | 'unauthenticated'
    | 'unsupported'
    | 'preview-or-disallowed-origin'
    | 'disabled-by-gate'
    | 'already-granted'
    | 'denied'
    | 'snoozed'
    | 'account-push-off'
  canWebPushSubscribe: boolean
}

export function evaluatePushPromptEligibility(
  input: PushEligibilityInput,
): PushEligibilityDecision {
  if (!input.isSignedIn) {
    return { show: false, reason: 'unauthenticated', canWebPushSubscribe: false }
  }
  if (input.mode === 'unsupported') {
    return { show: false, reason: 'unsupported', canWebPushSubscribe: false }
  }
  if (!input.originAllowed || input.isPreviewHost || input.previewBlockedByApi) {
    return {
      show: false,
      reason: 'preview-or-disallowed-origin',
      canWebPushSubscribe: false,
    }
  }
  if (!input.enabled) {
    return { show: false, reason: 'disabled-by-gate', canWebPushSubscribe: false }
  }
  if (input.mode === 'browser' && input.permission === 'granted') {
    return { show: false, reason: 'already-granted', canWebPushSubscribe: false }
  }
  if (input.mode === 'browser' && input.permission !== 'default') {
    return { show: false, reason: 'denied', canWebPushSubscribe: false }
  }
  if (input.snoozed) {
    return { show: false, reason: 'snoozed', canWebPushSubscribe: false }
  }
  if (input.accountPushOff) {
    return { show: false, reason: 'account-push-off', canWebPushSubscribe: false }
  }
  return {
    show: true,
    reason: 'eligible',
    canWebPushSubscribe: input.mode === 'browser' && Boolean(input.vapidPublicKey),
  }
}

export function resolvePushPromptTiming(cookieConsentSettled: boolean): {
  delayMs: number
  mobileBottomClass: string
  desktopBottomClass: string
} {
  return cookieConsentSettled
    ? {
        delayMs: 1200,
        mobileBottomClass: 'bottom-[92px]',
        desktopBottomClass: 'md:bottom-[68px]',
      }
    : {
        delayMs: 3500,
        mobileBottomClass: 'bottom-[164px]',
        desktopBottomClass: 'md:bottom-[104px]',
      }
}

export function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4)
  const safe = (base64 + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(safe)
  const out = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}
