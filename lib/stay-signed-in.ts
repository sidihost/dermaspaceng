/**
 * "Stay signed in?" rules, shown once after a sign-in and before the person
 * reaches the page they were going to. Pure helpers: safe on client and server.
 *
 * Every sign-in still creates a 30-day session (see `createSession`), so
 * someone who leaves the question unanswered keeps exactly that.
 */

export const STAY_PROMPT_PATH = '/signin/stay'

const HOUR = 60 * 60
const DAY = 24 * HOUR

/** "Yes" for a customer. */
export const STAY_CUSTOMER_SECONDS = 90 * DAY
/** "Yes" for admin and staff: same as today, never longer. */
export const STAY_TEAM_SECONDS = 30 * DAY
/** "No": the cookie goes when the browser closes, and the server stops at 24h. */
export const STAY_NO_SECONDS = 24 * HOUR
/** The question can only be answered soon after signing in. */
export const STAY_ANSWER_WINDOW_SECONDS = HOUR

/** Session length for an answer, counted from the moment of sign-in. */
export function stayLifetimeSeconds(stay: boolean, role: string | null | undefined): number {
  if (!stay) return STAY_NO_SECONDS
  return (role || 'user') === 'user' ? STAY_CUSTOMER_SECONDS : STAY_TEAM_SECONDS
}

export function stayLifetimeDays(role: string | null | undefined): number {
  return stayLifetimeSeconds(true, role) / DAY
}

/** Send a signed-in person through the question on the way to `target`. */
export function withStaySignedInPrompt(target: string): string {
  if (target === STAY_PROMPT_PATH || target.startsWith(`${STAY_PROMPT_PATH}?`)) return target
  return `${STAY_PROMPT_PATH}?redirect=${encodeURIComponent(target)}`
}
