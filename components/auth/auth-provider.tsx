'use client'

import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { SWRConfig } from 'swr'
import type { InitialAuthState } from '@/lib/auth-bootstrap-helpers'
import {
  clearCachedUser,
  hasClientAuthChangedSinceLoad,
  hasNewAuthCookieSinceLoad,
  writeCachedUser,
} from '@/lib/auth-cache'

const DEFAULT_INITIAL_AUTH: InitialAuthState = {
  user: null,
  preferences: null,
  hasSessionCookie: false,
  resolved: false,
}

const AuthBootstrapContext = createContext<InitialAuthState>(DEFAULT_INITIAL_AUTH)

export function useAuthBootstrap(): InitialAuthState {
  return useContext(AuthBootstrapContext)
}

export function AuthProvider({
  initialAuth,
  children,
}: {
  initialAuth: InitialAuthState
  children: React.ReactNode
}) {
  const pathname = usePathname() ?? ''
  const isLogoutRoute = pathname === '/logout' || pathname.startsWith('/logout/')
  const [clientSuperseded, setClientSuperseded] = useState(false)
  const syncedInitialRef = useRef<InitialAuthState | null>(null)

  // Reset client-superseded state if Next.js hands us a brand-new server
  // `initialAuth` object (e.g. after router.refresh()).
  useEffect(() => {
    setClientSuperseded(false)
  }, [initialAuth])

  // Once an in-tab login, logout, or cross-tab auth update occurs after the
  // initial SSR document load, supersede the static SSR snapshot so subsequent
  // SPA route transitions never revert SWR fallback or wipe the new session.
  useEffect(() => {
    const markSuperseded = () => setClientSuperseded(true)
    const onStorage = (e: StorageEvent) => {
      if (e.key === null || e.key.startsWith('dermaspace.auth.user')) {
        setClientSuperseded(true)
      }
    }
    window.addEventListener('user-updated', markSuperseded)
    window.addEventListener('auth-logout', markSuperseded)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('user-updated', markSuperseded)
      window.removeEventListener('auth-logout', markSuperseded)
      window.removeEventListener('storage', onStorage)
    }
  }, [])

  // Keep localStorage display cache and non-sensitive `ds_auth_uid` cookie
  // synchronized with the server-verified initial session on initial hydration,
  // without clobbering subsequent in-tab or cross-tab sign-ins on SPA nav.
  useEffect(() => {
    if (isLogoutRoute) {
      clearCachedUser()
      setClientSuperseded(true)
      return
    }
    if (clientSuperseded || hasClientAuthChangedSinceLoad() || hasNewAuthCookieSinceLoad()) {
      return
    }
    if (syncedInitialRef.current === initialAuth) {
      return
    }
    syncedInitialRef.current = initialAuth
    if (!initialAuth.resolved) return
    if (initialAuth.user) {
      writeCachedUser(initialAuth.user as unknown as Record<string, unknown>)
    } else if (!initialAuth.hasSessionCookie) {
      clearCachedUser()
    }
  }, [isLogoutRoute, clientSuperseded, initialAuth])

  const effectiveBootstrap: InitialAuthState = clientSuperseded
    ? DEFAULT_INITIAL_AUTH
    : initialAuth

  const swrConfigValue = useMemo(
    () =>
      effectiveBootstrap.resolved
        ? {
            fallback: {
              '/api/auth/me': {
                user: effectiveBootstrap.user,
                preferences: effectiveBootstrap.preferences,
              },
            },
          }
        : {},
    [effectiveBootstrap.resolved, effectiveBootstrap.user, effectiveBootstrap.preferences],
  )

  return (
    <AuthBootstrapContext.Provider value={effectiveBootstrap}>
      <SWRConfig value={swrConfigValue}>{children}</SWRConfig>
    </AuthBootstrapContext.Provider>
  )
}
