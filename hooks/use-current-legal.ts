'use client'

import useSWR from 'swr'
import { FALLBACK_LEGAL_STATE, fetchCurrentLegalState } from '@/lib/legal-current'

export function useCurrentLegalState() {
  const { data, error, isLoading, mutate } = useSWR(
    '/api/legal/current',
    fetchCurrentLegalState,
    { revalidateOnFocus: true },
  )
  return {
    legalState: data ?? FALLBACK_LEGAL_STATE,
    isLoading: isLoading && !error,
    refresh: mutate,
  }
}
