'use client'

import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Eye, EyeOff, Plus, ChevronRight } from 'lucide-react'
import { BrandButterfly } from '@/components/shared/brand-butterfly'
import { Button } from '@/components/ui/button'
import { FundWalletModal } from './fund-wallet-modal'
import { TransactionIcon, transactionSign } from './transaction-visuals'
import { cn } from '@/lib/utils'
import {
  formatWalletCurrency,
  formatWalletDisplayName,
  parseTransactionSummary,
} from '@/lib/wallet-ui'

export interface WalletLastTransaction {
  type: 'credit' | 'debit' | 'refund'
  amount: number
  date: string
  description?: string | null
  paymentMethod?: string | null
  status?: 'pending' | 'completed' | 'failed' | 'cancelled'
}

interface WalletCardProps {
  balance: number
  currency?: string
  userName?: string
  lastTransaction?: WalletLastTransaction
  onInspectLastTransaction?: () => void
  className?: string
}

export function WalletCard({
  balance,
  currency = 'NGN',
  userName,
  lastTransaction,
  onInspectLastTransaction,
  className,
}: WalletCardProps) {
  const [showBalance, setShowBalance] = useState(true)
  const [fundModalOpen, setFundModalOpen] = useState(false)

  const walletTitle = formatWalletDisplayName(userName)
  const parsedLast = lastTransaction
    ? parseTransactionSummary(lastTransaction.description, lastTransaction.type)
    : null

  const lastTransactionFooter = lastTransaction && parsedLast && (
    <span className="flex w-full min-w-0 items-center gap-3 text-left text-white">
      <TransactionIcon
        type={lastTransaction.type}
        description={lastTransaction.description}
        className="h-4 w-4 flex-shrink-0 text-white/75"
      />
      <span className="min-w-0 flex-1">
        <span className="block text-[11px] text-white/75">
          Last transaction &middot; {lastTransaction.date}
          {lastTransaction.status && lastTransaction.status !== 'completed' && (
            <span className="capitalize"> &middot; {lastTransaction.status}</span>
          )}
        </span>
        <span className="block truncate text-[13px] font-medium sm:text-sm">
          {parsedLast.title}
        </span>
      </span>
      <span
        className={cn(
          'flex-shrink-0 whitespace-nowrap text-[13px] font-semibold tabular-nums sm:text-sm',
          (lastTransaction.status === 'failed' ||
            lastTransaction.status === 'cancelled') &&
            'line-through',
        )}
      >
        {showBalance
          ? `${transactionSign(lastTransaction.type)}${formatWalletCurrency(lastTransaction.amount, currency)}`
          : '••••••'}
      </span>
      {onInspectLastTransaction && (
        <ChevronRight className="h-4 w-4 flex-shrink-0 text-white/75" aria-hidden="true" />
      )}
    </span>
  )

  return (
    <>
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2 }}
        className={cn(
          'relative w-full max-w-full overflow-hidden rounded-3xl bg-[#7B2D8E]',
          className,
        )}
      >
        {/* The logo butterfly, tone on tone behind the balance */}
        <BrandButterfly className="pointer-events-none absolute right-3 top-14 h-36 w-36 text-derma-500/50 sm:right-40 sm:top-3 sm:h-60 sm:w-60" />

        <div className="relative z-10 p-5 text-white sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-white text-[#7B2D8E]">
                <BrandButterfly className="h-6 w-6" />
              </span>
              <p className="min-w-0 text-sm font-semibold sm:text-base">{walletTitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowBalance((prev) => !prev)}
              className="flex h-11 w-11 flex-shrink-0 cursor-pointer items-center justify-center rounded-full bg-derma-800 text-white transition-colors hover:bg-derma-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              aria-label={showBalance ? 'Hide balance' : 'Show balance'}
            >
              {showBalance ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
            </button>
          </div>

          <div className="mt-9 flex flex-col gap-6 sm:mt-14 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm text-white/85">Available balance</p>
              <AnimatePresence mode="wait">
                <motion.div
                  key={showBalance ? 'visible' : 'hidden'}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="mt-1 flex min-h-12 items-center sm:min-h-14"
                >
                  {showBalance ? (
                    <p
                      className={cn(
                        'font-semibold leading-tight tracking-tight tabular-nums text-white [overflow-wrap:anywhere]',
                        balance >= 1e8 ? 'text-3xl sm:text-4xl' : 'text-[2.5rem] sm:text-5xl',
                      )}
                    >
                      {formatWalletCurrency(balance, currency)}
                    </p>
                  ) : (
                    <div className="flex items-center gap-2.5" role="img" aria-label="Balance hidden">
                      {[0, 1, 2, 3, 4, 5].map((dot) => (
                        <span key={dot} className="h-3 w-3 rounded-full bg-white/70" />
                      ))}
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            <Button
              type="button"
              onClick={() => setFundModalOpen(true)}
              className="h-12 w-full flex-shrink-0 cursor-pointer gap-2 rounded-full border-0 bg-white px-6 text-sm font-semibold text-[#7B2D8E] shadow-none transition-colors hover:bg-derma-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto"
              size="lg"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              Add money
            </Button>
          </div>
        </div>

        {/* Last transaction */}
        {lastTransaction && parsedLast && (
          onInspectLastTransaction ? (
            <button
              type="button"
              onClick={onInspectLastTransaction}
              className="relative z-10 block w-full cursor-pointer bg-derma-800 px-5 py-3.5 transition-colors hover:bg-derma-900 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white sm:px-8 sm:py-4"
              aria-label={`Inspect last transaction: ${parsedLast.title}`}
            >
              {lastTransactionFooter}
            </button>
          ) : (
            <div className="relative z-10 w-full bg-derma-800 px-5 py-3.5 sm:px-8 sm:py-4">
              {lastTransactionFooter}
            </div>
          )
        )}
      </motion.div>

      <FundWalletModal
        open={fundModalOpen}
        onOpenChange={setFundModalOpen}
        currentBalance={balance}
      />
    </>
  )
}
