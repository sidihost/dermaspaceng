import { DISMISS_COOLDOWN_MS, isNewsletterPopupSuppressedPath, SHOW_COOLDOWN_MS } from './newsletter-popup'

export const SIGNUP_DWELL_MS = 45_000
export const SIGNUP_STORAGE_KEYS = {
  startedAt: 'ds.signup.startedAt',
  dismissedAt: 'ds.signup.dismissedAt',
  lastShownAt: 'ds.signup.lastShownAt',
  sessionShown: 'ds.signup.sessionShown',
} as const

export function isSignupPopupSuppressedPath(pathname: string | null | undefined): boolean {
  if (isNewsletterPopupSuppressedPath(pathname)) return true
  const path = pathname!.toLowerCase()
  return /(^|\/)(checkout|continue-payment)(\/|$)/.test(path) ||
    /^\/(consultation|free-consultation|blocked|survey)(\/|$)/.test(path)
}

export function signupScrollProgress(scrollY: number, documentHeight: number, viewportHeight: number): number {
  const distance = documentHeight - viewportHeight
  return distance > 0 ? Math.max(0, Math.min(1, scrollY / distance)) : 0
}

export function shouldShowSignupPopup(input: {
  pathname: string | null | undefined
  enabled: boolean
  authLoading: boolean
  signedIn: boolean
  cookiesSettled: boolean
  pageVisible: boolean
  interrupted: boolean
  elapsedMs: number
  scrollProgress: number
  shownInSession: boolean
  dismissedAt: number | null
  lastShownAt: number | null
  now: number
}): boolean {
  if (!input.enabled || input.authLoading || input.signedIn || !input.cookiesSettled) return false
  if (isSignupPopupSuppressedPath(input.pathname) || !input.pageVisible || input.interrupted) return false
  if (!Number.isFinite(input.elapsedMs) || input.elapsedMs < SIGNUP_DWELL_MS) return false
  if (!Number.isFinite(input.scrollProgress) || input.scrollProgress < 0.5) return false
  if (input.shownInSession) return false
  if (input.dismissedAt !== null && Number.isFinite(input.dismissedAt) &&
    input.now - input.dismissedAt < DISMISS_COOLDOWN_MS) return false
  if (input.lastShownAt !== null && Number.isFinite(input.lastShownAt) &&
    input.now - input.lastShownAt < SHOW_COOLDOWN_MS) return false
  return true
}
