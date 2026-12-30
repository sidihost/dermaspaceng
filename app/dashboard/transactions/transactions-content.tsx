'use client'

/**
 * /dashboard/transactions — full wallet transaction history.
 *
 * Mirrors the /dashboard/bookings page so the two account histories
 * have a consistent visual language: filter pills, status counts,
 * branded empty states, and the same row spacing rhythm.
 *
 * Data comes from /api/wallet/transactions which already returns the
 * user's transactions ordered newest-first with pre-formatted
 * amounts. The page is intentionally a "history" surface only —
 * funding the wallet stays on /dashboard/wallet so we don't fork the
 * action UI.
 */

import * as React from 'react'
import Link from 'next/link'
import useSWR from 'swr'
import { ArrowLeft, ArrowRight, Plus } from 'lucide-react'
import Header from '@/components/layout/header'
import Footer from '@/components/layout/footer'
import PageLoader from '@/components/shared/page-loader'
import { BrandButterfly } from '@/components/shared/brand-butterfly'
import {
  MoneySummary,
  TransactionRowContent,
} from '@/components/wallet/transaction-visuals'
import { parseTransactionSummary } from '@/lib/wallet-ui'

interface Transaction {
  id: number
  type: 'credit' | 'debit' | 'refund'
  amount: number
  currency: string
  status: 'pending' | 'completed' | 'failed' | 'cancelled'
  payment_method: 'wallet' | 'paystack' | 'bank_transfer' | 'cash'
  description: string | null
  created_at: string
  reference?: string | null
  payment_reference?: string | null
  formattedAmount?: string
  formattedDate?: string
}

type FilterKey = 'all' | 'credit' | 'debit' | 'refund'

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'credit', label: 'Money in' },
  { key: 'debit', label: 'Spent' },
  { key: 'refund', label: 'Refunds' },
]

const fetcher = (url: string) =>
  fetch(url, { credentials: 'include' }).then(async (r) => {
    if (r.status === 401) return { unauthenticated: true } as const
    if (!r.ok) throw new Error('Failed to load transactions')
    return r.json() as Promise<{
      success: boolean
      transactions: Transaction[]
    }>
  })

function formatRelativeDate(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  if (diffDays <= 0) {
    return date.toLocaleTimeString('en-NG', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
  }
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) {
    return date.toLocaleDateString('en-NG', { weekday: 'long' })
  }
  return date.toLocaleDateString('en-NG', {
    month: 'short',
    day: 'numeric',
    year: now.getFullYear() !== date.getFullYear() ? 'numeric' : undefined,
  })
}

export default function TransactionsContent() {
  const [filter, setFilter] = React.useState<FilterKey>('all')
  const { data, error, isLoading, mutate } = useSWR<
    { success: boolean; transactions: Transaction[] } | { unauthenticated: true }
  >('/api/wallet/transactions?limit=200', fetcher, {
    revalidateOnFocus: true,
    dedupingInterval: 30_000,
  })

  // Self-heal stuck "Pending" fundings.
  // ------------------------------------------------------------------
  // If Paystack's webhook was missed (or never configured), a wallet
  // funding can sit at "pending" forever — which is exactly what the
  // history screen showed: rows of "Wallet funding via Paystack …
  // Pending" that never resolved. When we detect any pending rows on
  // load we hit /api/wallet/reconcile ONCE (it re-checks each pending
  // funding directly with Paystack, then credits / fails / cancels it
  // via the shared idempotent finaliser) and re-fetch the list so the
  // statuses flip without the customer doing anything. Guarded by a
  // ref so it only fires once per mount, never in a loop.
  const reconciledRef = React.useRef(false)
  const hasPending =
    !!data &&
    'transactions' in data &&
    data.transactions.some((t) => t.status === 'pending')
  React.useEffect(() => {
    if (reconciledRef.current || !hasPending) return
    reconciledRef.current = true
    ;(async () => {
      try {
        await fetch('/api/wallet/reconcile', { credentials: 'include' })
        await mutate()
      } catch {
        /* best-effort — the cron sweep is the backstop */
      }
    })()
  }, [hasPending, mutate])

  // Use a real ellipsis character (…) instead of `\u2026`. JSX
  // double-quoted attributes are parsed as HTML attribute values,
  // not JS string literals, so a backslash-u escape would render
  // as the six literal characters `\u2026` — that was the bug.
  if (isLoading) return <PageLoader label="Loading your transactions…" />

  if (data && 'unauthenticated' in data) {
    return (
      <>
        <Header />
        <main className="min-h-screen bg-white">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 sm:py-20 text-center">
            <h1 className="text-xl sm:text-2xl font-semibold text-gray-900">
              Sign in to see your transactions
            </h1>
            <p className="mt-2 text-sm text-gray-500 max-w-md mx-auto">
              Your wallet activity is private to your account. Sign in to
              review every credit, debit and refund in one place.
            </p>
            <div className="mt-6 flex flex-col sm:flex-row gap-2 justify-center">
              <Link
                href="/signin?next=/dashboard/transactions"
                className="inline-flex items-center justify-center gap-2 px-5 h-11 rounded-full bg-[#7B2D8E] text-white text-sm font-semibold hover:bg-[#6B2278] transition-colors"
              >
                Sign in
              </Link>
            </div>
          </div>
        </main>
        <Footer />
      </>
    )
  }

  const transactions: Transaction[] =
    (data && 'transactions' in data ? data.transactions : []) ?? []

  const filtered = transactions.filter((t) => {
    if (filter === 'all') return true
    return t.type === filter
  })

  const counts = {
    all: transactions.length,
    credit: transactions.filter((t) => t.type === 'credit').length,
    debit: transactions.filter((t) => t.type === 'debit').length,
    refund: transactions.filter((t) => t.type === 'refund').length,
  }

  // Aggregate totals — money in (completed credits + refunds) and
  // money spent (completed debits). We only count `completed` so a
  // failed/abandoned debit doesn't inflate either side.
  const completed = transactions.filter((t) => t.status === 'completed')
  const totalIn = completed
    .filter((t) => t.type === 'credit' || t.type === 'refund')
    .reduce((s, t) => s + t.amount, 0)
  const totalOut = completed
    .filter((t) => t.type === 'debit')
    .reduce((s, t) => s + t.amount, 0)

  return (
    <>
      <Header />
      <main className="min-h-screen overflow-x-clip bg-derma-50">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-10 min-w-0">
          {/* Breadcrumb */}
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-1.5 min-h-11 text-sm font-medium text-gray-600 hover:text-[#7B2D8E] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to dashboard
          </Link>

          {/* Header */}
          <div className="mt-2 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold text-gray-900 tracking-tight">
                Transactions
              </h1>
              <p className="mt-1 text-sm text-gray-600">
                Every wallet credit, debit, and refund on your Dermaspace account.
              </p>
            </div>
            <Link
              href="/dashboard/wallet"
              className="inline-flex items-center justify-center gap-2 self-start sm:self-auto px-5 h-11 rounded-full bg-[#7B2D8E] text-white text-sm font-semibold hover:bg-[#6B2278] transition-colors"
            >
              <Plus className="w-4 h-4" />
              Top up wallet
            </Link>
          </div>

          {/* Summary tiles — quick read of money flow without opening
              individual rows. Hidden from screen readers if there's no
              data, since "₦0 in" carries no meaning in that case. */}
          {transactions.length > 0 && (
            <MoneySummary
              className="mt-6"
              moneyIn={totalIn}
              moneyOut={totalOut}
              inNote={`${counts.credit + counts.refund} credit${counts.credit + counts.refund === 1 ? '' : 's'}`}
              outNote={`${counts.debit} payment${counts.debit === 1 ? '' : 's'}`}
            />
          )}

          {/* Filter pills */}
          <div className="mt-6 -mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto scrollbar-hide">
            <div className="inline-flex gap-2">
              {FILTERS.map(({ key, label }) => {
                const active = filter === key
                const count = counts[key]
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    aria-pressed={active}
                    className={`inline-flex cursor-pointer items-center gap-2 px-4 h-11 rounded-full text-[13px] font-semibold whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#7B2D8E] text-white'
                        : 'bg-white text-gray-700 hover:bg-derma-100'
                    }`}
                  >
                    {label}
                    <span className={`tabular-nums font-medium ${active ? 'text-white/85' : 'text-gray-500'}`}>
                      {count}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* List */}
          <div className="mt-4">
            {error ? (
              <div className="rounded-3xl bg-derma-100 p-5 text-sm text-derma-950 font-semibold">
                We couldn&apos;t load your transactions. Refresh the page or
                try again in a moment.
              </div>
            ) : filtered.length === 0 ? (
              <EmptyState filter={filter} />
            ) : (
              <ul className="rounded-3xl bg-white p-2 sm:p-3">
                {filtered.map((tx) => (
                  <TransactionRow key={tx.id} tx={tx} />
                ))}
              </ul>
            )}
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}

function EmptyState({ filter }: { filter: FilterKey }) {
  const copy: Record<FilterKey, { title: string; body: string }> = {
    all: {
      title: 'No transactions yet',
      body: 'Top up your wallet or book a treatment and your activity will appear here.',
    },
    credit: {
      title: 'No credits yet',
      body: 'Wallet top-ups and incoming credits will show up here.',
    },
    debit: {
      title: 'Nothing spent yet',
      body: 'Payments for bookings and treatments will appear here.',
    },
    refund: {
      title: 'No refunds',
      body: 'Refunds for cancelled or adjusted bookings would show up here.',
    },
  }

  return (
    <div className="rounded-3xl bg-white p-8 sm:p-12 text-center">
      <BrandButterfly className="mx-auto mb-5 h-20 w-20 text-derma-200" />
      <h2 className="text-base sm:text-lg font-semibold text-gray-900">
        {copy[filter].title}
      </h2>
      <p className="mt-1.5 text-sm text-gray-500 max-w-sm mx-auto">
        {copy[filter].body}
      </p>
      <Link
        href="/dashboard/wallet"
        className="mt-5 inline-flex items-center justify-center gap-2 px-5 h-11 rounded-full bg-[#7B2D8E] text-white text-sm font-semibold hover:bg-[#6B2278] transition-colors"
      >
        Top up your wallet
        <ArrowRight className="w-4 h-4" />
      </Link>
    </div>
  )
}

function TransactionRow({ tx }: { tx: Transaction }) {
  // Deep link to the full detail page when the row has a reference.
  const reference = tx.payment_reference || tx.reference || null
  const row = (
    <TransactionRowContent
      transaction={tx}
      date={formatRelativeDate(tx.created_at)}
      showChevron={Boolean(reference)}
    />
  )

  if (!reference) return <li className="px-2 py-3.5 sm:px-3">{row}</li>

  return (
    <li>
      <Link
        href={`/dashboard/transactions/${encodeURIComponent(reference)}`}
        className="block rounded-2xl px-2 py-3.5 transition-colors hover:bg-derma-50 focus-visible:outline-2 focus-visible:outline-[#7B2D8E] sm:px-3"
        aria-label={`View details for ${parseTransactionSummary(tx.description, tx.type, reference).title}`}
      >
        {row}
      </Link>
    </li>
  )
}
