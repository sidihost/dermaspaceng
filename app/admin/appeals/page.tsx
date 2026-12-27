'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Loader2, Search, X } from 'lucide-react'
import { AppealCard, type AppealDecision, type AppealItem } from '@/components/admin/appeal-card'
import { markSurfaceSeen } from '@/components/admin/sidebar'
import { AuthArt } from '@/components/auth/auth-art'
import { AccentTitle } from '@/components/auth/auth-shell'
import { LogoButterfly } from '@/components/previews/preview-parts'
import { useNotify } from '@/components/shared/notify'

const TABS = [
  { id: 'pending', label: 'Waiting', count: 'pending' },
  { id: 'approved', label: 'Approved', count: 'approved' },
  { id: 'rejected', label: 'Declined', count: 'rejected' },
  { id: 'all', label: 'All', count: 'total' },
] as const

const SEARCH_WAIT_MS = 250

export default function AdminAppealsPage() {
  const notify = useNotify()
  const [statusFilter, setStatusFilter] = useState<(typeof TABS)[number]['id']>('pending')
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [appeals, setAppeals] = useState<AppealItem[]>([])
  const [counts, setCounts] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [acting, setActing] = useState<{ id: string; decision: AppealDecision } | null>(null)
  const latestRequest = useRef(0)

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), SEARCH_WAIT_MS)
    return () => clearTimeout(timer)
  }, [search])

  const fetchAppeals = useCallback(async () => {
    // Only the newest request may fill the list, so a slow one can't overwrite it.
    const request = ++latestRequest.current
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ status: statusFilter })
      if (query) params.set('search', query)
      const res = await fetch(`/api/admin/appeals?${params.toString()}`, { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (request !== latestRequest.current) return
      if (!res.ok) throw new Error(data?.error || 'Failed to load appeals')
      setAppeals(data.appeals ?? [])
      if (data.counts) {
        setCounts(data.counts)
        markSurfaceSeen('appeals', Number(data.counts.pending ?? 0))
      }
    } catch (err) {
      if (request !== latestRequest.current) return
      setError(err instanceof Error ? err.message : 'Failed to load appeals')
    } finally {
      if (request === latestRequest.current) setLoading(false)
    }
  }, [statusFilter, query])

  useEffect(() => {
    fetchAppeals()
  }, [fetchAppeals])

  const handleDecision = async (appealId: string, decision: AppealDecision, note: string) => {
    setActing({ id: appealId, decision })
    try {
      const res = await fetch(`/api/admin/appeals/${encodeURIComponent(appealId)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, reviewNote: note.trim() || undefined }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        notify.error('Could not update appeal', data?.error || 'Please try again.')
        return
      }
      notify.success(
        decision === 'approved' ? 'Appeal approved' : 'Appeal declined',
        decision === 'approved'
          ? 'The account has been reinstated and notified by email.'
          : 'The user has been notified of the decision by email.',
      )
      await fetchAppeals()
    } catch {
      notify.error('Network error', 'Could not submit decision.')
    } finally {
      setActing(null)
    }
  }

  return (
    <div>
      <header className="pt-4">
        <AuthArt scene="appeal" layout="band" className="h-[104px] rounded-[22px] sm:h-[120px]">
          <h1 className="flex flex-col text-[23px] font-bold leading-[1.05] tracking-tight sm:block sm:text-3xl">
            <AccentTitle plain="Account" accentText="appeals" inherit />
          </h1>
          <p className="mt-1 text-[13px] text-white/85">
            {counts.pending > 0 ? `${counts.pending} waiting for you` : 'Nothing waiting for you'}
          </p>
        </AuthArt>
      </header>

      <div className="mt-3 flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div
          role="group"
          aria-label="Filter appeals"
          className="grid grid-cols-4 gap-1 rounded-2xl border border-[#7B2D8E]/15 bg-white p-1 lg:w-[440px]"
        >
          {TABS.map((tab) => {
            const active = statusFilter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`flex min-h-[50px] cursor-pointer flex-col items-center justify-center rounded-xl outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-1 ${
                  active ? 'bg-[#7B2D8E] text-white' : 'text-gray-600 hover:bg-[#F9F5FB]'
                }`}
              >
                <span className={`text-base font-bold leading-tight tabular-nums ${active ? '' : 'text-gray-900'}`}>
                  {counts[tab.count]}
                </span>
                <span className="text-xs font-medium leading-tight">{tab.label}</span>
              </button>
            )
          })}
        </div>

        <div className="relative w-full lg:max-w-xs">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input
            type="search"
            aria-label="Search appeals"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, email or reference"
            className="h-11 w-full rounded-xl border border-[#7B2D8E]/15 bg-white pl-10 pr-11 text-base text-gray-900 placeholder:text-gray-400 focus:border-[#7B2D8E] focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute inset-y-0 right-0 grid w-11 place-items-center text-gray-400 hover:text-gray-600"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <section aria-label="Appeals" aria-busy={loading} className="mt-3">
        {error ? (
          <div role="alert" className="rounded-2xl border border-[#7B2D8E]/15 bg-white p-6 text-center">
            <p className="mb-3 text-sm text-gray-700">{error}</p>
            <button
              type="button"
              onClick={fetchAppeals}
              className="ds-btn-plain mx-auto !w-auto text-sm font-semibold text-[#7B2D8E]"
            >
              Try again
            </button>
          </div>
        ) : loading && appeals.length === 0 ? (
          <div className="flex justify-center py-16" role="status">
            <Loader2 className="h-6 w-6 animate-spin text-[#7B2D8E]" />
            <span className="sr-only">Loading appeals</span>
          </div>
        ) : appeals.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-[#7B2D8E]/15 bg-white px-6 py-9 text-center">
            <LogoButterfly className="mb-3 w-12 text-[#C79BDB]" />
            <p className="text-[15px] font-semibold text-gray-900">
              {query ? 'No match' : statusFilter === 'pending' ? 'All answered' : 'Nothing here yet'}
            </p>
            <p className="mt-1 text-[13px] text-gray-600">
              {query
                ? 'Try another name, email or reference.'
                : statusFilter === 'pending'
                  ? 'New appeals will show up here.'
                  : 'Appeals move here once you answer them.'}
            </p>
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 items-start gap-2.5 transition-opacity lg:grid-cols-2 ${loading ? 'opacity-50' : ''}`}
          >
            {appeals.map((appeal) => (
              <AppealCard
                key={appeal.id}
                appeal={appeal}
                acting={acting?.id === appeal.id ? acting.decision : null}
                onDecide={(decision, note) => handleDecision(appeal.id, decision, note)}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
