'use client'

import { useCallback, useEffect, useState } from 'react'
import { BrowserPushSettings } from '@/components/shared/browser-push-settings'
import { PreferenceGroup, PreferenceLoadState, PreferenceRow, useAutoSave } from '@/components/shared/preference-list'

type Preferences = Record<
  'emailNotifications' | 'newUserAlerts' | 'complaintAlerts' | 'giftCardAlerts' | 'consultationAlerts',
  boolean
>

/** Team alert switches, shared by every admin, saved to /api/admin/preferences. */
export function AdminNotificationPreferences() {
  const [saved, setSaved] = useState<Preferences | null>(null)
  const [failed, setFailed] = useState(false)
  const { states, change } = useAutoSave<Preferences>(
    (update) => setSaved((current) => current && update(current)),
    async (key, next) => {
      const res = await fetch('/api/admin/preferences', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ notifications: { [key]: next } }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
    },
  )

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const res = await fetch('/api/admin/preferences', { credentials: 'include', cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setSaved((await res.json()).preferences.notifications)
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => { void load() }, [load])

  const row = (key: keyof Preferences) => ({
    checked: saved?.[key] ?? false,
    state: states[key],
    onChange: (next: boolean) => void change(key, next),
  })

  return (
    <div className="space-y-7 rounded-2xl border border-gray-200 bg-white p-4 sm:p-6">
      <BrowserPushSettings />
      {saved ? (
        <>
          <PreferenceGroup title="Team email" description="These choices apply to every admin and save as you make them.">
            <PreferenceRow title="Email notifications" description="Send enabled alert types to the team's notification mailbox. Bell and browser alerts stay on." {...row('emailNotifications')} />
          </PreferenceGroup>
          <PreferenceGroup title="Alert types" description="Shared by admins and staff. Choose which new-item alerts the team receives. Replies, live chat and security messages stay on.">
            <PreferenceRow title="New user registrations" description="When someone signs up" {...row('newUserAlerts')} />
            <PreferenceRow title="New complaints" description="New support tickets, contact messages and callback requests" {...row('complaintAlerts')} />
            <PreferenceRow title="Gift card requests" description="New gift card requests and paid orders; not redemptions" {...row('giftCardAlerts')} />
            <PreferenceRow title="Consultation bookings" description="When a new consultation is requested, online or through chat" {...row('consultationAlerts')} />
          </PreferenceGroup>
        </>
      ) : (
        <PreferenceLoadState failed={failed} onRetry={() => void load()} />
      )}
    </div>
  )
}
