'use client'

import { useEffect, useState } from 'react'
import { connectBrowserPush } from '@/lib/browser-push'

export function BrowserPushSettings() {
  const [message, setMessage] = useState('Checking this browser…')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let active = true
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
      setMessage('Connect this browser to receive replies and updates, even when the site is closed.')
      return
    }
    connectBrowserPush().then(
      () => { if (active) setMessage('Device connected. Alerts follow your saved notification preferences.') },
      (error) => { if (active) setMessage(error.message) },
    )
    return () => { active = false }
  }, [])

  async function run(test: boolean) {
    setBusy(true)
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        await Notification.requestPermission()
      }
      const subscription = await connectBrowserPush()
      if (!test) {
        setMessage('Device connected. Alerts follow your saved notification preferences.')
        return
      }
      const response = await fetch('/api/push/test', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      })
      const result = await response.json()
      if (!response.ok || !result.ok) throw new Error(result.error || `Test failed (HTTP ${response.status}).`)
      setMessage('Test accepted by the push service. Check your device; browser or system Focus settings may hide the pop-up.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not connect. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-label="Browser push" className="mb-4 rounded-xl border border-gray-200 bg-white p-4">
      <h3 className="text-sm font-semibold text-gray-900">Browser notifications</h3>
      <p role="status" aria-live="polite" className="mt-1 text-xs leading-relaxed text-gray-600">{message}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void run(false)} className="rounded-lg bg-[#7B2D8E] px-3 py-2 text-xs font-semibold text-white disabled:opacity-60">
          {busy ? 'Checking…' : 'Reconnect this device'}
        </button>
        <button type="button" disabled={busy} onClick={() => void run(true)} className="rounded-lg border border-gray-200 px-3 py-2 text-xs font-semibold text-[#7B2D8E] disabled:opacity-60">
          Send test
        </button>
      </div>
      <p className="mt-2 text-xs text-gray-500">Only sends to this browser, never to other devices or customers. Connecting does not change your notification preferences.</p>
    </section>
  )
}
