'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useState } from 'react'
import useSWRInfinite from 'swr/infinite'
import { ArrowUpRight, Monitor, Smartphone, Play, RefreshCw, Settings2, VideoOff } from 'lucide-react'
import { replayBytes, replayDuration, type ReplaySettings, type ReplaySummary } from '@/lib/session-replay'
import { LagosTime, ReplayError, ReplayHeading, ReplayLoading, ReplayPrivacy, replayFetcher, replayPrimary, replaySecondary } from './recordings-ui'

type Page = { recordings: ReplaySummary[]; settings: ReplaySettings; nextCursor: string | null }
export function RecordingsList() {
  const params = useSearchParams(), userId = params.get('userId')
  const [device, setDevice] = useState('')
  const { data, error, mutate, size, setSize, isValidating } = useSWRInfinite<Page>(
    (index, previous: Page | null) => {
      if (index && !previous?.nextCursor) return null
      const q = new URLSearchParams()
      if (userId) q.set('userId', userId)
      if (device) q.set('device', device)
      if (index) q.set('cursor', previous!.nextCursor!)
      return `/api/admin/recordings?${q}`
    }, replayFetcher, { revalidateOnFocus: false, shouldRetryOnError: false },
  )
  const settings = data?.[0]?.settings, rows = data?.flatMap(p => p.recordings) || []
  const more = Boolean(data?.[data.length - 1]?.nextCursor)
  return <div className="space-y-5">
    <ReplayHeading title="Session recordings" description="Replay consented visits to your public pages: clicks, scrolling and the journey between pages.">
      <Link className={replaySecondary} href="/admin/recordings/settings"><Settings2 className="h-4 w-4" /> Recording settings</Link>
    </ReplayHeading>
    {settings && <section aria-label="Recording status" className="flex flex-wrap items-center gap-x-6 gap-y-3 px-1 text-sm">
      <span className="inline-flex items-center gap-2 font-medium text-gray-900"><span className={`h-2 w-2 rounded-full ${settings.enabled ? 'bg-derma-600' : 'bg-gray-400'}`} />{settings.enabled ? 'Recording is on' : 'Recording is off'}</span>
      <span className="text-gray-600">Kept for {settings.retentionDays} days</span>
      <span className="text-gray-600">{replayBytes(settings.usedBytesToday)} / {settings.dailyLimitMb} MB daily cap</span>
    </section>}
    {settings && !settings.available && <ReplayError message="Database setup is pending. Ask the owner to approve and apply scripts/731-first-party-session-replay.sql. The rest of the site works normally, and nothing is being recorded." />}
    <section className="overflow-hidden rounded-2xl bg-white" aria-label="Session recordings">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-7">
        <div><h2 className="text-base font-semibold text-gray-900">Recorded visits</h2><p className="mt-1 text-xs text-gray-500">Newest first · Times in Lagos{userId ? ' · Selected customer' : ''}</p></div>
        <div className="flex flex-wrap items-center gap-2">
          {userId && <Link className={replaySecondary} href="/admin/recordings">All customers</Link>}
          <label className="sr-only" htmlFor="replay-device">Filter by device</label>
          <select id="replay-device" value={device} onChange={e => { setDevice(e.target.value); void setSize(1) }}
            className="min-h-11 rounded-lg bg-gray-50 px-3 text-sm text-gray-700 focus-visible:outline-2 focus-visible:outline-derma-600">
            <option value="">All devices</option><option value="phone">Phone</option><option value="desktop">Desktop</option>
          </select>
          <button aria-label="Refresh recordings" title="Refresh recordings" disabled={isValidating} className={replaySecondary} onClick={() => { void mutate() }}><RefreshCw className={`h-4 w-4 ${isValidating ? 'animate-spin' : ''}`} /></button>
        </div>
      </div>
      {!data && !error && <ReplayLoading />}
      {error && <div className="px-5 pb-5"><ReplayError message={error.message} retry={() => { void mutate() }} /></div>}
      {data && !rows.length && <div className="px-5 py-14 text-center sm:py-20"><VideoOff className="mx-auto h-8 w-8 text-derma-600" /><h3 className="mt-5 text-lg font-semibold text-gray-900">No recordings yet</h3><p className="mx-auto mt-3 max-w-md text-sm leading-6 text-gray-500">{settings?.enabled ? 'Visits appear after a customer agrees to analytics and browses a public page. Try another device filter if you expected a visit.' : 'Recording is switched off. Review the privacy protections and storage limits in settings before turning it on.'}</p>{!settings?.enabled && <Link href="/admin/recordings/settings" className={`${replayPrimary} mt-6`}>Review recording settings</Link>}</div>}
      {rows.length > 0 && <>
        <div className="hidden grid-cols-[1.1fr_1fr_1fr_80px_80px] gap-5 bg-gray-50 px-7 py-3 text-xs font-medium text-gray-500 lg:grid" aria-hidden="true"><span>Visitor</span><span>Journey</span><span>Recorded · Lagos</span><span>Duration</span><span className="text-right">Replay</span></div>
        <ol className="divide-y divide-gray-100">
          {rows.map(row => <li key={row.id}>
            <Link href={`/admin/recordings/${row.id}`} className="group grid min-w-0 gap-4 px-5 py-5 transition-colors hover:bg-derma-50 focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-derma-600 sm:px-7 lg:grid-cols-[1.1fr_1fr_1fr_80px_80px] lg:items-center lg:gap-5">
              <div className="flex min-w-0 items-center gap-3"><span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-derma-50 text-derma-700">{row.device === 'phone' ? <Smartphone className="h-5 w-5" /> : <Monitor className="h-5 w-5" />}</span><div className="min-w-0"><p className="break-words text-sm font-medium text-gray-900">{row.customer_name || 'Anonymous visitor'}</p><p className="mt-1 text-xs text-gray-500">{row.device === 'phone' ? 'Phone' : 'Desktop'} · {row.width} × {row.height}</p></div><ArrowUpRight className="ml-auto h-4 w-4 shrink-0 text-derma-600 lg:hidden" /></div>
              <div className="min-w-0"><p className="break-all font-mono text-xs text-derma-800">{row.entry_path}</p><p className="mt-1.5 text-xs text-gray-500">{row.page_count} {row.page_count === 1 ? 'page' : 'pages'} · {replayBytes(row.compressed_bytes)}</p></div>
              <div className="flex items-center justify-between gap-3 text-xs text-gray-500 lg:block"><LagosTime at={row.started_at} /><span className="font-medium tabular-nums text-gray-800 lg:hidden">{replayDuration(row.duration_ms)}</span></div>
              <p className="hidden text-sm tabular-nums text-gray-700 lg:block">{replayDuration(row.duration_ms)}</p>
              <span className="hidden items-center justify-end gap-1.5 text-sm font-medium text-derma-700 lg:flex"><Play className="h-3.5 w-3.5" /> Watch</span>
            </Link>
          </li>)}
        </ol>
      </>}
      {rows.length > 0 && <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-5 py-4 sm:px-7"><p className="text-xs text-gray-500" role="status">Showing {rows.length} {rows.length === 1 ? 'recording' : 'recordings'}</p>{more && <button className={replaySecondary} disabled={isValidating} onClick={() => { void setSize(size + 1) }}>{isValidating ? 'Loading…' : 'Load older recordings'}</button>}</footer>}
    </section>
    <div className="px-1"><ReplayPrivacy /></div>
  </div>
}
