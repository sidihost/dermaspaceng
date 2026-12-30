'use client'

import { useState } from 'react'
import { BrandButterfly } from '@/components/shared/brand-butterfly'
import { TransactionRowContent } from './transaction-visuals'
import {
  TransactionDetailSheet,
  type TransactionDetail,
} from './transaction-detail-sheet'
import { formatWalletTransactionDate, parseTransactionSummary } from '@/lib/wallet-ui'

export interface Transaction {
  id: number | string
  type: 'credit' | 'debit' | 'refund'
  amount: number
  currency: string
  status: 'pending' | 'completed' | 'failed' | 'cancelled'
  payment_method: 'wallet' | 'paystack' | 'bank_transfer' | 'cash'
  payment_reference?: string | null
  reference?: string | null
  paystack_reference?: string | null
  error_message?: string | null
  description: string | null
  created_at: string
  formattedAmount?: string
  formattedDate?: string
}

interface TransactionListProps {
  transactions: Transaction[]
  showLoadMore?: boolean
  onLoadMore?: () => void
  isLoading?: boolean
  emptyMessage?: string
  selectedTransaction?: Transaction | null
  onSelectTransaction?: (tx: Transaction | null) => void
}

export function TransactionList({
  transactions,
  showLoadMore,
  onLoadMore,
  isLoading,
  emptyMessage = 'No transactions yet',
  selectedTransaction,
  onSelectTransaction,
}: TransactionListProps) {
  const [internalSelected, setInternalSelected] = useState<Transaction | null>(
    null,
  )
  const [internalOpen, setInternalOpen] = useState(false)

  const isControlled = onSelectTransaction !== undefined
  const activeTransaction = isControlled ? selectedTransaction ?? null : internalSelected
  const isSheetOpen = isControlled ? Boolean(selectedTransaction) : internalOpen

  const openDetail = (transaction: Transaction) => {
    if (isControlled) {
      onSelectTransaction(transaction)
    } else {
      setInternalSelected(transaction)
      setInternalOpen(true)
    }
  }

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      if (isControlled) {
        onSelectTransaction(null)
      } else {
        setInternalOpen(false)
      }
    }
  }

  if (transactions.length === 0 && !isLoading) {
    return (
      <div className="flex flex-col items-center px-6 pb-12 pt-8 text-center">
        <BrandButterfly className="h-20 w-20 text-derma-200" />
        <h3 className="mt-5 text-base font-semibold text-gray-900">
          {emptyMessage}
        </h3>
        <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-gray-600">
          Your transactions will appear here once you fund or use your wallet.
        </p>
      </div>
    )
  }

  return (
    <div>
      <ul className="px-2 pb-2 sm:px-3 sm:pb-3">
        {transactions.map((transaction) => (
          <li key={transaction.id}>
            <button
              type="button"
              onClick={() => openDetail(transaction)}
              className="w-full cursor-pointer rounded-2xl px-2 py-3.5 text-left transition-colors hover:bg-derma-50 focus-visible:outline-2 focus-visible:outline-[#7B2D8E] active:bg-derma-100 sm:px-3"
              aria-label={`View transaction ${parseTransactionSummary(transaction.description, transaction.type).title}`}
            >
              <TransactionRowContent
                transaction={transaction}
                date={
                  transaction.formattedDate ||
                  formatWalletTransactionDate(transaction.created_at)
                }
              />
            </button>
          </li>
        ))}
      </ul>

      {/* Loading State */}
      {isLoading && (
        <div>
          {[1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-3 sm:gap-4 px-4 sm:px-5 py-4">
              <div className="h-10 w-10 sm:h-11 sm:w-11 animate-pulse rounded-full bg-gray-100 flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-4 w-2/3 animate-pulse rounded bg-gray-100" />
                <div className="h-3 w-1/2 animate-pulse rounded bg-gray-100" />
              </div>
              <div className="h-4 w-20 animate-pulse rounded bg-gray-100 flex-shrink-0" />
            </div>
          ))}
        </div>
      )}

      {/* Load More */}
      {showLoadMore && !isLoading && (
        <div className="px-4 pb-5 sm:px-6">
          <button
            type="button"
            onClick={onLoadMore}
            className="h-11 w-full cursor-pointer rounded-full bg-derma-100 text-sm font-semibold text-[#7B2D8E] transition-colors hover:bg-derma-200"
          >
            Load more transactions
          </button>
        </div>
      )}

      <TransactionDetailSheet
        transaction={activeTransaction as TransactionDetail | null}
        open={isSheetOpen}
        onOpenChange={handleOpenChange}
      />
    </div>
  )
}
