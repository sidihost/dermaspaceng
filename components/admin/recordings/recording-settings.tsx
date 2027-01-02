'use client'

import { useState, type FormEvent } from 'react'
import useSWR from 'swr'
import { Save } from 'lucide-react'
import type { ReplaySettings } from '@/lib/session-replay'
import { ReplayError, ReplayHeading, ReplayLoading, ReplayPrivacy, replayFetcher, replayPrimary } from './recordings-ui'

export function RecordingSettings() {
  const { data, error, mutate } = useSWR('/api/admin/recordings', replayFetcher, { revalidateOnFocus: false, shouldRetryOnError: false })
  return <div className="space-y-5">
    <ReplayHeading back title="Recording settings" description="Choose when to record and how much to keep. Changes apply to new uploads immediately." />
    {!data && !error && <ReplayLoading />}
    {error && <ReplayError message={error.message} retry={() => { void mutate() }} />}
    {data && <SettingsForm initial={data.settings} saved={settings => { void mutate({ ...data, settings }, false) }} />}
  </div>
}
function SettingsForm({ initial, saved }: { initial: ReplaySettings; saved: (settings: ReplaySettings) => void }) {
  const [enabled, setEnabled] = useState(initial.enabled), [days, setDays] = useState(initial.retentionDays), [cap, setCap] = useState(initial.dailyLimitMb)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [message, setMessage] = useState('')
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('')
    try {
      const response = await fetch('/api/admin/recordings', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled, retentionDays: days, dailyLimitMb: cap }) })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Settings were not saved')
      saved(body.settings); setMessage('Recording settings saved.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Settings were not saved') }
    finally { setBusy(false) }
  }
  return <form onSubmit={submit} className="rounded-2xl bg-white p-5 sm:p-8">
    {!initial.available && <div className="mb-6"><ReplayError message="Setup is pending. The owner must approve and apply migration 731 before recordings can be enabled. Do not run all pending migrations." /></div>}
    <fieldset disabled={!initial.available || busy} className="space-y-8 disabled:opacity-60">
      <label className="flex cursor-pointer items-start gap-4">
        <input type="checkbox" checked={enabled} onChange={e => setEnabled(e.target.checked)} className="mt-1 h-5 w-5 shrink-0 accent-derma-600" />
        <span><span className="block text-base font-semibold text-gray-900">Record consented public visits</span><span className="mt-2 block max-w-2xl text-sm leading-6 text-gray-500">Off by default. Only visitors who allow analytics are eligible. Admin and staff browsing is not recorded. Switching off stops new uploads, but keeps existing recordings until they expire.</span></span>
      </label>
      <div className="grid gap-6 border-t border-gray-100 pt-7 sm:grid-cols-2">
        <div><label htmlFor="replay-retention" className="block text-sm font-medium text-gray-900">Keep recordings for</label><div className="mt-3 flex items-center gap-3"><input id="replay-retention" type="number" min={1} max={30} required value={days} onChange={e => setDays(e.target.valueAsNumber)} className="min-h-11 w-24 rounded-lg bg-gray-50 px-3 text-sm focus-visible:outline-2 focus-visible:outline-derma-600" /><span className="text-sm text-gray-500">days</span></div><p className="mt-3 text-xs leading-5 text-gray-500">1–30 days. Shortening this deletes older recordings immediately and cannot be undone.</p></div>
        <div><label htmlFor="replay-cap" className="block text-sm font-medium text-gray-900">Daily storage cap</label><div className="mt-3 flex items-center gap-3"><input id="replay-cap" type="number" min={10} max={1024} required value={cap} onChange={e => setCap(e.target.valueAsNumber)} className="min-h-11 w-28 rounded-lg bg-gray-50 px-3 text-sm focus-visible:outline-2 focus-visible:outline-derma-600" /><span className="text-sm text-gray-500">MB / day</span></div><p className="mt-3 text-xs leading-5 text-gray-500">Compressed recording data, 10–1024 MB. Uploads stop at the cap and resume after midnight UTC (1 AM Lagos).</p></div>
      </div>
    </fieldset>
    <section aria-label="Privacy and limits" className="mt-8 rounded-xl bg-derma-50 p-5">
      <h2 className="text-sm font-semibold text-derma-900">Privacy is built in</h2>
      <ul className="mt-3 list-disc space-y-2 pl-5 text-xs leading-6 text-derma-900"><li>All text and form values are hidden before upload. No audio, video, canvas, network logs or console logs.</li><li>Only public browsing is included. Booking, health, consultation, sign-in, account, wallet, payment and chat pages are excluded.</li><li>Maximum 15 minutes and 4 MB compressed per recording; 2,000 new recordings per day. Large or unsupported visits are skipped rather than slowing the site.</li><li>Expired recordings are hidden immediately and pruned on site traffic. For deletion during idle periods, enable the daily “Session replay retention” job in Admin → Schedules. Database backups have their own retention.</li></ul>
    </section>
    <div className="mt-6"><ReplayPrivacy /></div>
    {error && <div className="mt-5"><ReplayError message={error} /></div>}
    {message && <p role="status" className="mt-5 text-sm font-medium text-derma-800">{message}</p>}
    <button type="submit" disabled={busy || !initial.available} className={`${replayPrimary} mt-7`}><Save className="h-4 w-4" />{busy ? 'Saving…' : 'Save settings'}</button>
  </form>
}
