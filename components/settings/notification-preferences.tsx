'use client'

import { useCallback, useEffect, useState } from 'react'
import { BrowserPushSettings } from '@/components/shared/browser-push-settings'
import { useNotify } from '@/components/shared/notify'
import { PreferenceGroup, PreferenceLoadState, PreferenceRow, useAutoSave } from '@/components/shared/preference-list'
import { isSoundMuted, setSoundMuted } from '@/lib/notification-sound'

const KEYS = ['push_notifications', 'transaction_alerts', 'email_notifications', 'budget_alerts', 'promotional_emails'] as const
type Preferences = Record<(typeof KEYS)[number], boolean>

async function savePreference(key: keyof Preferences, next: boolean) {
  const res = await fetch('/api/wallet/settings', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ [key]: next }),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
}

/** Customer notification settings. Every switch saves to the account as it changes. */
export function NotificationPreferences({ onBlockedHelp }: { onBlockedHelp: () => void }) {
  const notify = useNotify()
  const [saved, setSaved] = useState<Preferences | null>(null)
  const [failed, setFailed] = useState(false)
  const [soundOn, setSoundOn] = useState(true)
  const { states, change } = useAutoSave<Preferences>(
    (update) => setSaved((current) => current && update(current)),
    savePreference,
  )

  const load = useCallback(async () => {
    setFailed(false)
    try {
      const res = await fetch('/api/wallet/settings', { credentials: 'include', cache: 'no-store' })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const { settings } = await res.json()
      // A missing column means its default: everything on except offers.
      setSaved(Object.fromEntries(
        KEYS.map((key) => [key, settings[key] ?? key !== 'promotional_emails']),
      ) as Preferences)
    } catch {
      setFailed(true)
    }
  }, [])

  useEffect(() => { void load() }, [load])
  useEffect(() => { setSoundOn(!isSoundMuted() && notify.isSoundEnabled()) }, [notify])

  const row = (key: keyof Preferences) => ({
    checked: saved?.[key] ?? false,
    state: states[key],
    onChange: (next: boolean) => void change(key, next),
  })

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6">
      <h2 className="text-lg font-semibold leading-tight text-gray-900">Notifications</h2>
      <p className="mt-1 text-[13px] leading-snug text-gray-600">Changes save as you make them.</p>

      <div className="mt-5 space-y-7">
        <BrowserPushSettings
          alertsOn={saved?.push_notifications ?? true}
          onConnected={() => { if (saved && !saved.push_notifications) void change('push_notifications', true) }}
          onBlockedHelp={onBlockedHelp}
        />

        {saved ? (
          <>
            <PreferenceGroup title="Phone and browser" description="Sent to every device you connect.">
              <PreferenceRow title="Push alerts" description="Booking updates, reminders and replies from our team" {...row('push_notifications')} />
              <PreferenceRow nested title="Wallet top-ups" description="When money lands in your wallet" disabled={!saved.push_notifications} {...row('transaction_alerts')} />
            </PreferenceGroup>

            <PreferenceGroup title="Email" description="Booking emails and receipts always arrive.">
              <PreferenceRow title="Optional emails" description="Everything below, on or off together" {...row('email_notifications')} />
              <PreferenceRow nested title="Budget alerts" description="When you get close to your monthly wallet budget" disabled={!saved.email_notifications} {...row('budget_alerts')} />
              <PreferenceRow nested title="Offers" description="Promotions and special prices" disabled={!saved.email_notifications} {...row('promotional_emails')} />
            </PreferenceGroup>
          </>
        ) : (
          <PreferenceLoadState failed={failed} onRetry={() => void load()} />
        )}

        <PreferenceGroup title="On this device">
          <PreferenceRow
            title="Sound"
            description="A soft chime while the site is open"
            checked={soundOn}
            onChange={(next) => {
              setSoundOn(next)
              setSoundMuted(!next)
              notify.setSoundEnabled(next)
            }}
          />
        </PreferenceGroup>
      </div>
    </div>
  )
}
