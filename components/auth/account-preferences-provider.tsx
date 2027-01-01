'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { useAuth } from '@/hooks/use-auth'
import {
  activateAccountPreferences, deactivateAccountPreferences, startAccountPreferenceSync,
} from '@/lib/account-preference-storage'

/** Resolve account settings before mounting consumers with mount-only state.
 * No modal, new prompt or additional consent step is introduced.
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
      if (userId) await activateAccountPreferences(userId, controller.signal)
      else deactivateAccountPreferences()
      if (live) setResolved(userId)
    }
    if (!isLoading) void load()
    const logout = () => { deactivateAccountPreferences(); setResolved(undefined) }
    window.addEventListener('auth-logout', logout)
    return () => {
      live = false
      controller.abort()
      window.clearTimeout(timeout)
      window.removeEventListener('auth-logout', logout)
    }
  }, [userId, isLoading])

  // Server and initial hydration agree. Visitors keep the normal site;
  // signed-in preference consumers wait for DB or the scoped offline copy.
  if (isLoading || resolved !== userId) {
    return <main className="flex min-h-[40dvh] items-center justify-center px-6 text-sm text-derma-800" aria-busy="true">Loading your preferences…</main>
  }
  return <div key={userId || 'visitor'} className="contents">{children}</div>
}
