'use client'

import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import useSWR from 'swr'
import { Play, Pause, RotateCcw, Trash2, DownloadCloud, Monitor, Smartphone, ArrowUpRight } from 'lucide-react'
import { replayBytes, replayDuration, type ReplaySummary } from '@/lib/session-replay'
import { LagosTime, ReplayError, ReplayHeading, ReplayLoading, ReplayPrivacy, replayFetcher, replayPrimary, replaySecondary } from './recordings-ui'

export function RecordingDetail() {
  const { id } = useParams<{ id: string }>()
  const { data, error, mutate } = useSWR(`/api/admin/recordings/${encodeURIComponent(id)}`, replayFetcher, { revalidateOnFocus: false, shouldRetryOnError: false })
  return <div className="space-y-5">
    <ReplayHeading back title="Visit replay" description="Watch the public browsing journey. Hidden text and blank private areas are intentional." />
    {!data && !error && <ReplayLoading />}
    {error && <ReplayError message={error.message} retry={() => { void mutate() }} />}
    {data && <Player key={id} recording={data.recording} />}
  </div>
}
function Player({ recording: r }: { recording: ReplaySummary }) {
  const router = useRouter(), frame = useRef<HTMLIFrameElement>(null)
  const [loaded, setLoaded] = useState(false), [ready, setReady] = useState(false)
  const [time, setTime] = useState(0), [duration, setDuration] = useState(r.duration_ms), [playing, setPlaying] = useState(false), [speed, setSpeed] = useState(1)
  const [pages, setPages] = useState<{ path: string; time: number }[]>([])
  const [error, setError] = useState(''), [confirmDelete, setConfirmDelete] = useState(false), [deleting, setDeleting] = useState(false)
  function send(type: string, values: Record<string, number> = {}) { frame.current?.contentWindow?.postMessage({ source: 'dermaspace-admin', type, ...values }, location.origin) }
  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.source !== frame.current?.contentWindow || event.origin !== location.origin || event.data?.source !== 'dermaspace-replay') return
      const m = event.data
      if (m.type === 'ready' && Number.isFinite(m.duration)) { setReady(true); setDuration(Math.max(0, m.duration)); setPages(Array.isArray(m.pages) ? m.pages : []) }
      if (m.type === 'time' && Number.isFinite(m.time)) { setTime(Math.max(0, m.time)); setPlaying(Boolean(m.playing)) }
      if (m.type === 'finished') { setPlaying(false) }
      if (m.type === 'error') { setError('This recording could not be played. Try loading it again.'); setReady(false) }
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [])
  useEffect(() => {
    if (!loaded || ready) return
    const timeout = window.setTimeout(() => setError('The player did not load. The recording may have expired, or your connection may be offline.'), 25000)
    return () => clearTimeout(timeout)
  }, [loaded, ready])
  async function remove() {
    setDeleting(true); setError('')
    try {
      const response = await fetch(`/api/admin/recordings/${r.id}`, { method: 'DELETE' })
      if (!response.ok) throw new Error((await response.json()).error || 'Could not delete recording')
      router.push('/admin/recordings')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not delete recording'); setDeleting(false) }
  }
  function seek(value: number) { setTime(value); setPlaying(false); send('seek', { time: value }) }
  return <>
    <section className="rounded-2xl bg-white px-5 py-5 sm:px-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3"><span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-derma-50 text-derma-700">{r.device === 'phone' ? <Smartphone className="h-5 w-5" /> : <Monitor className="h-5 w-5" />}</span><div className="min-w-0"><h2 className="break-words text-base font-semibold text-gray-900">{r.customer_name || 'Anonymous visitor'}</h2><p className="mt-1 text-xs text-gray-500"><LagosTime at={r.started_at} /> · Lagos</p></div></div>
        {r.user_id && <Link className={replaySecondary} href={`/admin/users/${encodeURIComponent(r.user_id)}`}>Customer profile <ArrowUpRight className="h-4 w-4" /></Link>}
      </div>
      <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2 border-t border-gray-100 pt-4 text-xs text-gray-500"><span>{r.device === 'phone' ? 'Phone' : 'Desktop'} · {r.width} × {r.height}</span><span>{r.page_count} {r.page_count === 1 ? 'page' : 'pages'}</span><span>{replayDuration(r.duration_ms)} recorded</span><span>{replayBytes(r.compressed_bytes)} compressed</span></div>
    </section>
    {error && <ReplayError message={error} retry={() => { setLoaded(false); setReady(false); setError('') }} />}
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_260px]">
      <section className="min-w-0 overflow-hidden rounded-2xl bg-white" aria-label="Recording player">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-derma-50 px-5 py-3 text-xs text-derma-900"><span className="min-w-0 break-all font-mono">{r.entry_path}</span><span className="shrink-0">Read-only replay</span></div>
        <div className="relative flex min-h-[340px] items-center justify-center bg-gray-100 sm:min-h-[420px]" style={loaded ? { height: r.device === 'phone' ? 'min(66vh, 680px)' : 'min(60vw, 540px)' } : undefined}>
          {!loaded ? <div className="max-w-sm px-6 py-10 text-center"><Play className="mx-auto h-9 w-9 text-derma-600" /><h3 className="mt-5 text-lg font-semibold text-gray-900">Ready when you are</h3><p className="mt-3 text-sm leading-6 text-gray-500">Load this visit to watch the recorded page. Playback does not send customer data to another service.</p><button className={`${replayPrimary} mt-6`} onClick={() => setLoaded(true)}><DownloadCloud className="h-4 w-4" /> Load recording · {replayBytes(r.compressed_bytes)}</button><p className="mt-3 text-xs leading-5 text-gray-500">Playback download is larger than the compressed recording.</p></div> :
            <><iframe ref={frame} title="Recorded customer visit" src={`/api/admin/recordings/${r.id}/player`} sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full border-0" />{!ready && !error && <p role="status" className="pointer-events-none absolute bottom-4 rounded-lg bg-white px-4 py-2 text-sm text-gray-600">Loading replay…</p>}</>}
        </div>
        <div className="space-y-4 px-5 py-5">
          <label htmlFor="replay-position" className="sr-only">Playback position in seconds</label>
          <input id="replay-position" type="range" min={0} max={Math.max(1, Math.ceil(duration / 1000))} step={0.1} value={Math.min(time / 1000, duration / 1000)} disabled={!ready} onChange={e => seek(Number(e.target.value) * 1000)} className="h-6 w-full cursor-pointer accent-derma-600 disabled:opacity-40" />
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <button className={replayPrimary} disabled={!ready} onClick={() => { if (playing) { send('pause'); setPlaying(false) } else { send('play', { time: time >= duration ? 0 : time }); setPlaying(true) } }}>{playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{playing ? 'Pause' : 'Play'}</button>
            <button className={replaySecondary} disabled={!ready} onClick={() => seek(0)} title="Restart replay" aria-label="Restart replay"><RotateCcw className="h-4 w-4" /></button>
            <span className="text-xs tabular-nums text-gray-600" aria-label="Playback time">{replayDuration(time)} / {replayDuration(duration)}</span>
            <div className="ml-auto"><label className="sr-only" htmlFor="replay-speed">Playback speed</label><select id="replay-speed" value={speed} disabled={!ready} onChange={e => { const value = Number(e.target.value); setSpeed(value); send('speed', { speed: value }) }} className="min-h-11 rounded-lg bg-gray-50 px-2 text-sm text-gray-700"><option value={0.5}>0.5×</option><option value={1}>1×</option><option value={1.5}>1.5×</option><option value={2}>2×</option></select></div>
          </div>
        </div>
      </section>
      <aside className="space-y-5">
        <section className="rounded-2xl bg-white p-5"><h2 className="text-sm font-semibold text-gray-900">Pages in this visit</h2><p className="mt-2 text-xs leading-5 text-gray-500">Jump to a page. Private pages are not included.</p>{!ready && <p className="mt-5 text-sm text-gray-500">Load the recording to see its timeline.</p>}<ol className="mt-4 divide-y divide-gray-100">{pages.map((page, i) => <li key={`${i}-${page.path}`}><button onClick={() => seek(page.time)} className="flex min-h-14 w-full items-start gap-3 py-3 text-left text-xs hover:text-derma-800"><span className="mt-0.5 shrink-0 tabular-nums text-gray-500">{replayDuration(page.time)}</span><span className="min-w-0 break-all font-mono leading-5 text-derma-800">{page.path}</span></button></li>)}</ol></section>
        <section className="rounded-2xl bg-white p-5"><h2 className="text-sm font-semibold text-gray-900">Manage this recording</h2><p className="mt-2 text-xs leading-5 text-gray-500">Deletion removes the recording and every event chunk from the active database.</p>{!confirmDelete ? <button onClick={() => setConfirmDelete(true)} className={`${replaySecondary} mt-4`}><Trash2 className="h-4 w-4" /> Delete recording</button> : <div className="mt-4"><p className="text-sm font-medium text-derma-900">Permanently delete this visit?</p><div className="mt-3 flex flex-wrap gap-2"><button disabled={deleting} onClick={remove} className={replayPrimary}>{deleting ? 'Deleting…' : 'Yes, delete'}</button><button disabled={deleting} onClick={() => setConfirmDelete(false)} className={replaySecondary}>Cancel</button></div></div>}</section>
      </aside>
    </div>
    <div className="px-1"><ReplayPrivacy /></div>
  </>
}
