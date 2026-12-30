'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { broadcastUserUpdated } from '@/lib/auth-cache'
import {
  EMPTY_PREFERENCES,
  toCustomerPreferences,
  type CustomerPreferences,
} from '@/lib/customer-preferences'
import { createPreferenceSaver, type SaveStatus } from '@/lib/preference-saver'

type Load = 'loading' | 'ready' | 'failed' | 'signed-out'

/** Loads the signed-in customer's answers and saves every change on its own. */
export function usePreferenceForm() {
  const [load, setLoad] = useState<Load>('loading')
  const [status, setStatus] = useState<SaveStatus>('idle')
  const [answers, setAnswers] = useState<CustomerPreferences>(EMPTY_PREFERENCES)
  const latest = useRef(answers)
  const saver = useRef<ReturnType<typeof createPreferenceSaver> | null>(null)

  const reload = useCallback(async () => {
    setLoad('loading')
    try {
      const res = await fetch('/api/user/preferences', { cache: 'no-store', signal: AbortSignal.timeout(15_000) })
      if (res.status === 401) return setLoad('signed-out')
      if (!res.ok) return setLoad('failed')
      const stored = toCustomerPreferences((await res.json()).preferences)
      latest.current = stored
      setAnswers(stored)
      saver.current = createPreferenceSaver({
        initial: stored,
        onStatus: setStatus,
        send: async (patch) => {
          const saved = await fetch('/api/user/preferences', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patch),
            keepalive: true,
            signal: AbortSignal.timeout(15_000),
          })
          if (saved.status === 401) return 'signed-out'
          if (!saved.ok) return 'failed'
          // Every open part of the site picks up the new answers.
          broadcastUserUpdated()
          return 'ok'
        },
      })
      setLoad('ready')
    } catch {
      // Never show an empty form here: it would look like the answers are gone.
      setLoad('failed')
    }
  }, [])

  const save = useCallback(() => void saver.current?.flush(), [])

  useEffect(() => {
    void reload()
    window.addEventListener('pagehide', save)
    window.addEventListener('online', save)
    return () => {
      window.removeEventListener('pagehide', save)
      window.removeEventListener('online', save)
      save()
    }
  }, [reload, save])

  // "Saved" has done its job after a moment. A problem stays until it is fixed.
  useEffect(() => {
    if (status !== 'saved') return
    const timer = setTimeout(() => setStatus('idle'), 3000)
    return () => clearTimeout(timer)
  }, [status])

  const update = useCallback((patch: Partial<CustomerPreferences>) => {
    latest.current = { ...latest.current, ...patch }
    setAnswers(latest.current)
    saver.current?.change(latest.current)
  }, [])

  const toggle = useCallback((key: 'concerns' | 'preferredServices', value: string) => {
    const list = latest.current[key]
    update({ [key]: list.includes(value) ? list.filter((v) => v !== value) : [...list, value] })
  }, [update])

  return { load, status, answers, update, toggle, save, reload }
}
