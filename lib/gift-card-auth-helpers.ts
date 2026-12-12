export interface GiftCardAuthUser {
  firstName?: string | null
  lastName?: string | null
  first_name?: string | null
  last_name?: string | null
  email?: string | null
}

export interface GiftCardAuthViewState {
  isAuthenticated: boolean
  showSignInNotice: boolean
  lockCheckout: boolean
}

/**
 * Resolves whether the /gift-cards UI should show the sign-in notice or lock
 * checkout. Never flashes a sign-in gate while auth is still hydrating, and
 * immediately unlocks whenever the shared AuthProvider resolves a user.
 */
export function resolveGiftCardAuthViewState(input: {
  user: GiftCardAuthUser | null | undefined
  isLoading: boolean
}): GiftCardAuthViewState {
  const isAuthenticated = Boolean(input.user)
  return {
    isAuthenticated,
    showSignInNotice: !isAuthenticated && !input.isLoading,
    lockCheckout: !isAuthenticated,
  }
}

export function formatGiftCardSenderName(
  user: GiftCardAuthUser | null | undefined,
): string {
  if (!user) return ''
  const first = (user.firstName ?? user.first_name ?? '').trim()
  const last = (user.lastName ?? user.last_name ?? '').trim()
  return `${first} ${last}`.trim()
}

export function sanitizeGiftCardReturnPath(
  rawPath: string | null | undefined,
  fallback = '/gift-cards',
): string {
  if (!rawPath || typeof rawPath !== 'string') return fallback
  const trimmed = rawPath.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback
  }
  return trimmed
}

export function buildGiftCardAuthHref(
  mode: 'signin' | 'signup',
  returnPath = '/gift-cards',
): string {
  const safePath = sanitizeGiftCardReturnPath(returnPath, '/gift-cards')
  return `/${mode}?redirect=${encodeURIComponent(safePath)}`
}
