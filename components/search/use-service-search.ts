'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SearchHit } from '@/lib/service-search'

const RECENT_KEY = 'ds.services.recent_searches'
const RECENT_MAX = 5
export const SEARCH_LIMIT = 8

// Storage throws in some private windows; recent searches are a nicety, so
// every failure just means an empty list.
function readRecent(): string[] {
  try {
    const list: unknown = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? '[]')
    if (!Array.isArray(list)) return []
    return list.filter((v): v is string => typeof v === 'string' && v.trim().length > 0).slice(0, RECENT_MAX)
  } catch {
    return []
  }
}

function writeRecent(list: string[]) {
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {
    /* not saved */
  }
}

export type SearchStatus = 'idle' | 'loading' | 'done' | 'error'

/** The query, its answers and recent searches, for either search screen. */
export function useServiceSearch() {
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<SearchStatus>('idle')
  const [hits, setHits] = useState<SearchHit[]>([])
  /** The query `hits` belong to, which trails `query` while someone types. */
  const [answered, setAnswered] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [recent, setRecent] = useState<string[]>([])

  useEffect(() => setRecent(readRecent()), [])

  const trimmed = query.trim()

  useEffect(() => {
    if (trimmed.length < 2) {
      setStatus('idle')
      setHits([])
      return
    }
    const request = new AbortController()
    setStatus('loading')
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/search/semantic', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: trimmed, limit: SEARCH_LIMIT, kinds: ['service', 'service-category', 'blog'] }),
          signal: request.signal,
        })
        if (!res.ok) throw new Error('search failed')
        const data = (await res.json()) as { results?: SearchHit[] }
        if (request.signal.aborted) return
        setHits(data.results ?? [])
        setAnswered(trimmed)
        setStatus('done')
      } catch {
        if (request.signal.aborted) return
        setHits([])
        setStatus('error')
      }
    }, 280)
    return () => {
      clearTimeout(timer)
      request.abort()
    }
  }, [trimmed, attempt])

  /** Keeps a search once it led somewhere, never half-typed words. */
  const remember = useCallback(() => {
    if (trimmed.length < 2) return
    const next = [trimmed, ...readRecent().filter((q) => q.toLowerCase() !== trimmed.toLowerCase())].slice(0, RECENT_MAX)
    writeRecent(next)
    setRecent(next)
  }, [trimmed])

  const forget = useCallback((value?: string) => {
    const next = value === undefined ? [] : readRecent().filter((q) => q !== value)
    writeRecent(next)
    setRecent(next)
  }, [])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  return { query, setQuery, status, hits, answered, recent, remember, forget, retry }
}

export type ServiceSearch = ReturnType<typeof useServiceSearch>
