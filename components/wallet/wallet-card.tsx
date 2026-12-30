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
        className="h-4 w-4 flex-shrink-0 text-white/75 max-[359px]:hidden"
      />
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-white/80">
          Last transaction &middot; {lastTransaction.date}
          {lastTransaction.status && lastTransaction.status !== 'completed' && (
            <span className="capitalize"> &middot; {lastTransaction.status}</span>
          )}
        </span>
        <span className="mt-0.5 block text-[15px] font-medium leading-snug [overflow-wrap:anywhere]">
          {parsedLast.title}
        </span>
      </span>
      <span
        className={cn(
          'flex-shrink-0 whitespace-nowrap text-[15px] font-semibold tabular-nums',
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
        <BrandButterfly className="pointer-events-none absolute -top-3 right-14 h-32 w-32 text-derma-500/50 sm:right-44 sm:top-1 sm:h-44 sm:w-44" />

        <div className="relative z-10 p-4 text-white sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-white text-[#7B2D8E]">
                <BrandButterfly className="h-5 w-5" />
              </span>
              <p className="min-w-0 text-sm font-semibold">{walletTitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setShowBalance((prev) => !prev)}
              className="relative flex h-9 w-9 flex-shrink-0 cursor-pointer items-center justify-center rounded-full bg-derma-800 text-white transition-colors before:absolute before:-inset-1 hover:bg-derma-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              aria-label={showBalance ? 'Hide balance' : 'Show balance'}
            >
              {showBalance ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>

          <div className="mt-4 flex flex-wrap items-end justify-between gap-x-4 gap-y-3 sm:mt-6">
            <div className="min-w-0">
              <p className="text-xs text-white/85">Available balance</p>
              <AnimatePresence mode="wait">
                <motion.div
                  key={showBalance ? 'visible' : 'hidden'}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.16 }}
                  className="flex min-h-10 items-center sm:min-h-11"
                >
                  {showBalance ? (
                    <p
                      className={cn(
                        'font-semibold leading-tight tracking-tight tabular-nums text-white [overflow-wrap:anywhere]',
                        balance >= 1e8 ? 'text-2xl sm:text-3xl' : 'text-[1.75rem] sm:text-4xl',
                      )}
                    >
                      {formatWalletCurrency(balance, currency)}
                    </p>
                  ) : (
                    <div className="flex items-center gap-2.5" role="img" aria-label="Balance hidden">
                      {[0, 1, 2, 3, 4, 5].map((dot) => (
                        <span key={dot} className="h-2.5 w-2.5 rounded-full bg-white/70" />
                      ))}
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            </div>

            <Button
              type="button"
              onClick={() => setFundModalOpen(true)}
              className="h-11 flex-shrink-0 cursor-pointer gap-1.5 rounded-full border-0 bg-white px-4 text-sm font-semibold text-[#7B2D8E] shadow-none transition-colors hover:bg-derma-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-5"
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
              className="relative z-10 block w-full cursor-pointer bg-derma-800 px-4 py-3.5 transition-colors hover:bg-derma-900 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white sm:px-6"
              aria-label={`Inspect last transaction: ${parsedLast.title}`}
            >
              {lastTransactionFooter}
            </button>
          ) : (
            <div className="relative z-10 w-full bg-derma-800 px-4 py-3.5 sm:px-6">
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
