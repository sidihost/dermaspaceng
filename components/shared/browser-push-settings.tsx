'use client'

import { useCallback, useEffect, useState } from 'react'
import { BellOff, BellRing, CircleHelp, RefreshCw, Send, Smartphone } from 'lucide-react'
import { connectBrowserPush } from '@/lib/browser-push'
import { currentPushPromptMode } from '@/lib/push-prompt-helpers'
import { HomeScreenSteps } from './home-screen-steps'

type Device = 'checking' | 'off' | 'connected' | 'blocked' | 'install' | 'unsupported' | 'failed'

const COPY: Record<Device, { title: string; text: string }> = {
  checking: { title: 'Checking this device', text: 'One moment.' },
  off: { title: 'This device is not connected', text: 'Turn on alerts to hear from us even when the site is closed.' },
  connected: { title: 'This device is connected', text: 'Alerts arrive here even when the site is closed.' },
  blocked: { title: 'Your browser is blocking alerts', text: 'Tap the icon beside the web address, set Notifications to Allow, then come back here.' },
  install: { title: 'Add Dermaspace to your Home Screen', text: 'iPhone and iPad only allow alerts from there.' },
  unsupported: { title: 'This browser cannot receive alerts', text: 'Open dermaspaceng.com in Chrome, Edge, Firefox or Safari.' },
  failed: { title: 'This device is not connected', text: '' },
}

/** The browser or phone in front of the person: its state and the one thing to do next. */
export function BrowserPushSettings({
  alertsOn = true,
  onConnected,
  onBlockedHelp,
}: {
  /** The account's push switch. A connected device stays silent while it is off. */
  alertsOn?: boolean
  /** After the person connects this device themselves. */
  onConnected?: () => void
  onBlockedHelp?: () => void
}) {
  const [device, setDevice] = useState<Device>('checking')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const check = useCallback(async () => {
    const mode = currentPushPromptMode()
    if (mode !== 'browser') return setDevice(mode === 'ios-install' ? 'install' : 'unsupported')
    if (Notification.permission !== 'granted') return setDevice(Notification.permission === 'denied' ? 'blocked' : 'off')
    try {
      await connectBrowserPush()
      setDevice('connected')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not connect. Please try again.')
      setDevice('failed')
    }
  }, [])

  useEffect(() => {
    void check()
    // Coming back from the browser's own settings.
    window.addEventListener('focus', check)
    return () => window.removeEventListener('focus', check)
  }, [check])

  async function connect() {
    setBusy(true)
    setMessage('')
    try {
      if (Notification.permission === 'default') await Notification.requestPermission()
      if (Notification.permission !== 'granted') {
        setDevice(Notification.permission === 'denied' ? 'blocked' : 'off')
        return
      }
      await connectBrowserPush()
      setDevice('connected')
      onConnected?.()
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not connect. Please try again.')
      setDevice('failed')
    } finally {
      setBusy(false)
    }
  }

  async function sendTest() {
    setBusy(true)
    setMessage('')
    try {
      const subscription = await connectBrowserPush()
      const response = await fetch('/api/push/test', {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ endpoint: subscription.endpoint }),
      })
      const result = await response.json()
      if (!response.ok || !result.ok) throw new Error(result.error || `Test failed (HTTP ${response.status}).`)
      setMessage('Test accepted by the push service. If nothing pops up, check Focus or Do Not Disturb on this device.')
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not send a test. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  const { title, text } = COPY[device]
  const silent = device === 'connected' && !alertsOn
  const Icon = device === 'connected' && alertsOn ? BellRing : device === 'install' ? Smartphone : BellOff
  const detail = message || (silent ? 'Push alerts are switched off below, so nothing is sent here.' : text)
  const button = 'inline-flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-full px-5 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 disabled:opacity-60 sm:w-auto'

  return (
    <section aria-label="Alerts on this device" className="rounded-xl bg-[#FAF6FB] p-4 sm:p-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-start gap-3.5">
          <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${device === 'connected' && alertsOn ? 'bg-[#7B2D8E] text-white' : 'bg-[#E4D3EC] text-[#5A1D6A]'}`}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[15px] font-semibold leading-tight text-gray-900">{title}</h3>
            <p role="status" aria-live="polite" className="mt-1 text-pretty text-[13px] leading-snug text-gray-600">{detail}</p>
          </div>
        </div>
        {(device === 'off' || device === 'failed') && (
          <button type="button" disabled={busy} onClick={() => void connect()} className={`${button} bg-[#7B2D8E] text-white hover:bg-[#5A1D6A]`}>
            {device === 'failed'
              ? <RefreshCw className="size-4 shrink-0" aria-hidden="true" />
              : <BellRing className="size-4 shrink-0" aria-hidden="true" />}
            {busy ? 'Connecting…' : device === 'failed' ? 'Try again' : 'Turn on alerts'}
          </button>
        )}
        {device === 'connected' && alertsOn && (
          <button type="button" disabled={busy} onClick={() => void sendTest()} className={`${button} border border-[#7B2D8E] bg-white text-[#7B2D8E] hover:bg-[#F1E6F5]`}>
            <Send className="size-4 shrink-0" aria-hidden="true" />
            {busy ? 'Sending…' : 'Send a test'}
          </button>
        )}
        {device === 'blocked' && onBlockedHelp && (
          <button type="button" onClick={onBlockedHelp} className={`${button} border border-[#7B2D8E] bg-white text-[#7B2D8E] hover:bg-[#F1E6F5]`}>
            <CircleHelp className="size-4 shrink-0" aria-hidden="true" />
            Show me how
          </button>
        )}
      </div>
      {device === 'install' && <div className="mt-4 rounded-lg bg-white p-3.5"><HomeScreenSteps /></div>}
    </section>
  )
}
