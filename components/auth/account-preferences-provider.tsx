'use client'

import { createContext, Fragment, useContext, useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '@/hooks/use-auth'
import {
  activateAccountPreferences, deactivateAccountPreferences, startAccountPreferenceSync,
} from '@/lib/account-preference-storage'

type AccountPreferenceState = { ready: boolean; accountId: string | null }
const AccountPreferencesContext = createContext<AccountPreferenceState>({ ready: false, accountId: null })
export const useAccountPreferences = () => useContext(AccountPreferencesContext)

/** Only preference-dependent widgets opt into waiting. Page children always
 * render, including signed-in server HTML and unsubmitted in-page forms.
 */
export function AccountPreferencesProvider({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth()
  const userId = user?.id || null
  const [resolved, setResolved] = useState<string | null | undefined>(userId ? undefined : null)
  useEffect(() => startAccountPreferenceSync(), [])
  useEffect(() => {
    let live = true
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), 5000)
    const load = async () => {
      try {
        if (userId) await activateAccountPreferences(userId, controller.signal)
        else deactivateAccountPreferences()
      } catch { /* Restricted storage must not strand preference consumers. */ }
      finally { if (live) setResolved(userId) }
    }
    if (!isLoading) void load()
    const logout = () => { deactivateAccountPreferences(); setResolved(null) }
    window.addEventListener('auth-logout', logout)
    return () => {
      live = false
      controller.abort()
      window.clearTimeout(timeout)
      window.removeEventListener('auth-logout', logout)
    }
  }, [userId, isLoading])

  const ready = !isLoading && resolved === userId
  return <AccountPreferencesContext.Provider value={{ ready, accountId: userId }}>{children}</AccountPreferencesContext.Provider>
}

/** Identity resets are restricted to opt-in account widgets, never page/forms. */
export function AccountPreferenceBoundary({ children }: { children: ReactNode }) {
  const { ready, accountId } = useAccountPreferences()
  return ready ? <Fragment key={accountId || 'visitor'}>{children}</Fragment> : null
}
