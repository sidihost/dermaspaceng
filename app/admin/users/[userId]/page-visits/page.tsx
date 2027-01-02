'use client'

import Link from 'next/link'
import { useParams } from 'next/navigation'
import useSWRInfinite from 'swr/infinite'
import { ArrowLeft, Activity, Loader2, AlertCircle } from 'lucide-react'
import type { PageVisitHistory } from '@/lib/admin-page-visits'
import profileStyles from '@/components/admin/profile-details.module.css'

async function fetchHistory(url: string): Promise<PageVisitHistory> {
  const response = await fetch(url, { cache: 'no-store' })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error || 'Could not load page history')
  return body
}

function formatVisitTime(value: string) {
  return new Date(value).toLocaleString('en-NG', {
    timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short',
  })
}

export default function ClientPageHistory() {
  const { userId } = useParams<{ userId: string }>()
  const { data, error, size, setSize, isValidating, mutate } = useSWRInfinite<PageVisitHistory>(
    (index, previous: PageVisitHistory | null) => {
      if (index > 0 && !previous?.nextCursor) return null
      return `/api/admin/users/${encodeURIComponent(userId)}/page-visits${
        index > 0 ? `?cursor=${encodeURIComponent(previous!.nextCursor!)}` : ''
      }`
    }, fetchHistory, { revalidateFirstPage: false, revalidateOnFocus: false, shouldRetryOnError: false },
  )
  const user = data?.[0]?.user
  const visits = data?.flatMap(page => page.visits) ?? []
  const total = data?.[0]?.total ?? 0
  const hasMore = Boolean(data?.[data.length - 1]?.nextCursor)
  const loading = !data && !error
  const loadingMore = isValidating && Boolean(data)
  const name = user ? `${user.first_name} ${user.last_name}`.trim() : 'Client'

  return (
    <div className={`${profileStyles.page} space-y-5`}>
      <Link href={`/admin/users/${encodeURIComponent(userId)}`}
        className="inline-flex min-h-11 items-center gap-2 text-sm text-gray-600 hover:text-derma-800">
        <ArrowLeft className="h-4 w-4" /> Back to client profile
      </Link>
      <header className="rounded-2xl bg-white p-5 sm:p-8">
        <div className="flex items-center gap-2 text-sm font-medium text-derma-800">
          <Activity className="h-4 w-4" /> Client activity
        </div>
        <h1 className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight text-gray-900">Pages visited</h1>
        <p className="mt-2 text-sm text-gray-600 break-words">{name}&apos;s recorded browsing history</p>
        <Link href={`/admin/recordings?userId=${encodeURIComponent(userId)}`}
          className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-derma-800 underline">
          Watch this customer&apos;s session recordings</Link>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-gray-100 pt-4">
          <p className="text-sm text-gray-600"><strong className="text-xl font-semibold tabular-nums text-derma-800">{total.toLocaleString()}</strong> recorded visits</p>
          <p className="text-xs leading-relaxed text-gray-500">Newest first · Times in Lagos · Sensitive link values hidden</p>
        </div>
      </header>
      {loading && <p role="status" className="flex items-center gap-2 p-5 text-sm text-gray-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading page history…</p>}
      {error && (
        <div role="alert" className="rounded-xl bg-derma-50 p-5 text-sm text-derma-900">
          <p className="flex items-center gap-2 font-medium"><AlertCircle className="h-4 w-4" /> {error.message}</p>
          <button onClick={() => mutate()} className="mt-3 min-h-11 rounded-lg bg-white px-4 font-medium hover:bg-derma-100">Try again</button>
        </div>
      )}
      {data && visits.length === 0 && <div className="rounded-2xl bg-white p-8 text-center"><Activity className="mx-auto mb-3 h-6 w-6 text-derma-600" /><h2 className="text-sm font-semibold text-gray-900">No recorded visits yet</h2><p className="mt-2 text-sm text-gray-500">Tracked visits will appear here when this client browses the site.</p></div>}
      {visits.length > 0 && (
        <section aria-label="Recorded page visits" className="rounded-2xl bg-white px-5 sm:px-8">
          <ol className="divide-y divide-gray-100">
            {visits.map(visit => (
              <li key={visit.id} className="min-w-0 py-5 sm:py-6">
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                  <h2 className="min-w-0 text-sm font-semibold leading-relaxed text-gray-900 [overflow-wrap:anywhere]">{visit.title || 'Untitled page'}</h2>
                  <time dateTime={visit.created_at} className="shrink-0 text-xs leading-relaxed text-gray-500">{formatVisitTime(visit.created_at)}</time>
                </div>
                <p dir="ltr" className="mt-2 rounded-lg bg-gray-50 px-3 py-3 font-mono text-xs leading-6 text-derma-800 [overflow-wrap:anywhere]">{visit.path}</p>
                {visit.referrer && <p dir="ltr" className="mt-2 text-xs leading-relaxed text-gray-500 [overflow-wrap:anywhere]"><span className="font-medium">From </span>{visit.referrer}</p>}
              </li>
            ))}
          </ol>
        </section>
      )}
      {data && visits.length > 0 && (
        <footer className="flex flex-col items-center gap-3 pb-6">
          <p role="status" aria-live="polite" className="text-xs text-gray-500">Showing {visits.length.toLocaleString()} of {total.toLocaleString()} recorded visits</p>
          {hasMore && <button disabled={isValidating} onClick={() => setSize(size + 1)}
            className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-derma-600 px-6 text-sm font-medium text-white hover:bg-derma-800 disabled:opacity-50">
            {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />} {loadingMore ? 'Loading visits…' : 'Load older visits'}
          </button>}
          {!hasMore && <p className="text-xs text-gray-500">You&apos;ve reached the beginning of this client&apos;s recorded history.</p>}
        </footer>
      )}
    </div>
  )
}
