'use client'

import { useState, useEffect, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { motion, AnimatePresence } from 'framer-motion'
import Header from '@/components/layout/header'
import Footer from '@/components/layout/footer'
import { WalletCard, TransactionList, FundWalletModal } from '@/components/wallet'
import { useFeatureFlag } from '@/lib/use-feature-flag'
import { FeatureUnavailable } from '@/components/shared/feature-unavailable'
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  Settings,
  CheckCircle,
  XCircle,
  AlertCircle,
  History,
  RefreshCw,
  UserRoundCheck,
  WalletMinimal,
} from 'lucide-react'
import { BrandButterfly } from '@/components/shared/brand-butterfly'
import { MoneySummary } from '@/components/wallet/transaction-visuals'
import { Button } from '@/components/ui/button'
import PageLoader from '@/components/shared/page-loader'
import {
  DEFAULT_FUND_AMOUNT,
  formatWalletCurrency,
  formatWalletTransactionDate,
  parseFundAmount,
} from '@/lib/wallet-ui'
import type { WalletTotals } from '@/lib/wallet'
import { clearCachedUser } from '@/lib/auth-cache'

interface Wallet {
  id: number
  balance: number
  currency: string
  formattedBalance: string
}

interface Transaction {
  id: number | string
  type: 'credit' | 'debit' | 'refund'
  amount: number
  currency: string
  status: 'pending' | 'completed' | 'failed' | 'cancelled'
  payment_method: 'wallet' | 'paystack' | 'bank_transfer' | 'cash'
  description: string | null
  created_at: string
  formattedAmount?: string
  formattedDate?: string
}

interface WalletSettings {
  monthly_budget: number | null
  budget_alert_threshold: number
  low_balance_alert: number
  email_notifications: boolean
}

// First-time setup, in the order GET /api/wallet does it: the wallet row, its
// owner, then default settings with payment alerts on.
const SETUP_STEPS = [
  { Icon: WalletMinimal, text: 'Creating your wallet' },
  { Icon: UserRoundCheck, text: 'Linking it to your account' },
  { Icon: BellRing, text: 'Turning on payment alerts' },
]

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

const HEADER_BUTTON =
  'relative flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-white text-gray-800 transition-colors before:absolute before:-inset-0.5 hover:bg-derma-100 hover:text-[#7B2D8E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]'

function WalletDashboardContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isLoading, setIsLoading] = useState(true)
  const [isNewUser, setIsNewUser] = useState(false)
  const [setupStep, setSetupStep] = useState(0)
  const [loadFailed, setLoadFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [wallet, setWallet] = useState<Wallet | null>(null)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [totals, setTotals] = useState<WalletTotals | null>(null)
  const [settings, setSettings] = useState<WalletSettings | null>(null)
  const [fundModalOpen, setFundModalOpen] = useState(false)
  const [fundAmount, setFundAmount] = useState(DEFAULT_FUND_AMOUNT)
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null)
  const [userName, setUserName] = useState<string>('')
  const [notification, setNotification] = useState<{
    type: 'success' | 'error' | 'warning'
    message: string
  } | null>(null)

  useEffect(() => {
    // Check for URL params from payment callbacks
    const success = searchParams.get('success')
    const error = searchParams.get('error')
    const amount = searchParams.get('amount')
    const fundParam = searchParams.get('fund')
    
    if (success === 'true') {
      setNotification({
        type: 'success',
        message: amount ? `Successfully funded N${parseInt(amount).toLocaleString()} to your wallet!` : 'Payment successful!'
      })
    } else if (error) {
      const errorMessages: Record<string, string> = {
        missing_reference: 'Payment reference not found',
        verification_failed: 'Payment verification failed',
        transaction_not_found: 'Transaction not found',
        payment_failed: searchParams.get('message') || 'Payment failed',
        payment_abandoned: 'Payment was cancelled',
        unknown_status: 'Unknown payment status',
        verification_error: 'Error verifying payment',
      }
      setNotification({
        type: 'error',
        message: errorMessages[error] || 'An error occurred'
      })
    }
    
    // Open fund modal on the linked amount if fund param is present
    if (fundParam) {
      setFundAmount(parseFundAmount(fundParam))
      setFundModalOpen(true)
    }
    
    // Clear URL params
    if (success || error || fundParam) {
      window.history.replaceState({}, '', '/dashboard/wallet')
    }
  }, [searchParams])

  useEffect(() => {
    const fetchWalletData = async () => {
      let loaded = false
      let redirecting = false
      try {
        const reqOpts: RequestInit = { credentials: 'include', cache: 'no-store' }
        // Fetch user data
        const authRes = await fetch('/api/auth/me', reqOpts)
        if (authRes.status === 401) {
          redirecting = true
          clearCachedUser()
          router.replace('/signin?redirect=/dashboard/wallet')
          return
        }
        if (authRes.ok) {
          const authData = await authRes.json()
          if (!authData?.user) {
            redirecting = true
            clearCachedUser()
            router.replace('/signin?redirect=/dashboard/wallet')
            return
          }
          setUserName(`${authData.user.firstName} ${authData.user.lastName}`)
        }

        // Check if user has already seen wallet onboarding from database
        const onboardingRes = await fetch('/api/wallet/onboarding', reqOpts)
        const onboardingData = onboardingRes.ok ? await onboardingRes.json() : { hasSeenOnboarding: true }

        let res: Response | null = null

        if (!onboardingData.hasSeenOnboarding) {
          // Check if this is a new user (no wallet transactions)
          const checkRes = await fetch('/api/wallet/transactions?limit=1', reqOpts)
          const checkData = checkRes.ok ? await checkRes.json() : { transactions: [] }
          const isFirstTime = !checkData.transactions || checkData.transactions.length === 0

          if (isFirstTime) {
            setSetupStep(0)
            setIsNewUser(true)
            setIsLoading(false)

            // This request creates the wallet. The steps play while it runs, and
            // the last one only completes once the wallet really exists.
            const creating = fetch('/api/wallet', reqOpts).catch(() => null)
            for (let step = 1; step < SETUP_STEPS.length; step++) {
              await wait(900)
              setSetupStep(step)
            }
            ;[res] = await Promise.all([creating, wait(900)])

            if (res?.ok) {
              setSetupStep(SETUP_STEPS.length)
              // Marks setup as seen and sends the welcome email. Not awaited, so a
              // slow email never holds the customer on this screen.
              fetch('/api/wallet/onboarding', {
                method: 'POST',
                credentials: 'include',
                keepalive: true,
              }).catch(err => console.error('Failed to save wallet onboarding:', err))
              await wait(1400)
            }
          }
        }

        res ??= await fetch('/api/wallet', reqOpts)
        if (res.ok) {
          const data = await res.json()
          loaded = true
          setWallet(data.wallet)
          setTransactions(data.transactions)
          setTotals(data.totals)
          setSettings(data.settings)

          // Safety net for missed/late Paystack webhooks: if any of the
          // user's transactions are still pending, ask the server to
          // re-check them directly with Paystack and credit/fail them.
          // If anything changed, refetch so the balance + statuses are
          // accurate without the user needing to refresh. This is
          // idempotent server-side, so it can never double-credit.
          const hasPending = Array.isArray(data.transactions)
            && data.transactions.some((t: Transaction) => t.status === 'pending')
          if (hasPending) {
            try {
              const rec = await fetch('/api/wallet/reconcile', reqOpts)
              if (rec.ok) {
                const recData = await rec.json()
                if (recData.credited || recData.failed || recData.cancelled) {
                  const refresh = await fetch('/api/wallet', reqOpts)
                  if (refresh.ok) {
                    const fresh = await refresh.json()
                    setWallet(fresh.wallet)
                    setTransactions(fresh.transactions)
                    setTotals(fresh.totals)
                    setSettings(fresh.settings)
                    if (recData.credited) {
                      setNotification({
                        type: 'success',
                        message: 'A pending payment was confirmed and added to your wallet.',
                      })
                    }
                  }
                }
              }
            } catch (err) {
              console.error('Wallet reconciliation failed:', err)
            }
          }
        } else if (res.status === 401) {
          redirecting = true
          clearCachedUser()
          router.replace('/signin?redirect=/dashboard/wallet')
        }
      } catch (error) {
        console.error('Failed to fetch wallet data:', error)
      } finally {
        // On a sign-in redirect the loader stays up until the page changes.
        if (!redirecting) {
          setLoadFailed(!loaded)
          setIsNewUser(false)
          setIsLoading(false)
        }
      }
    }

    fetchWalletData()
  }, [router, attempt])

  const loadMoreTransactions = async () => {
    try {
      const res = await fetch(`/api/wallet/transactions?offset=${transactions.length}`)
      if (res.ok) {
        const data = await res.json()
        setTransactions([...transactions, ...data.transactions])
      }
    } catch (error) {
      console.error('Failed to load more transactions:', error)
    }
  }

  const monthlyBudget = settings?.monthly_budget
  const budgetUsed = totals && monthlyBudget ? totals.spentThisMonth / monthlyBudget : 0

  const lastTransaction = transactions[0]

  // First-time wallet setup
  if (isNewUser) {
    const ready = setupStep >= SETUP_STEPS.length
    return (
      <main className="flex min-h-screen items-center justify-center overflow-hidden bg-[#7B2D8E] px-4 py-10 max-md:-mb-[calc(5rem+env(safe-area-inset-bottom))]">
        <div className="w-full max-w-sm">
          <div className="relative px-5 pb-6 text-center text-white">
            <BrandButterfly className="pointer-events-none absolute -right-6 -top-5 h-32 w-32 rotate-6 text-derma-500/45" />
            <span className="relative mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white text-[#7B2D8E]">
              <BrandButterfly className="h-8 w-8" />
            </span>
            <h1 className="relative mt-3 text-lg font-semibold tracking-tight" aria-live="polite">
              {ready ? 'Your wallet is ready' : 'Setting up your wallet'}
            </h1>
            <p className="relative mt-0.5 text-xs text-white/85">
              {ready ? 'Welcome to Dermaspace Wallet' : 'This only takes a moment'}
            </p>
          </div>

          <ol className="relative rounded-3xl bg-white p-3">
            {SETUP_STEPS.map(({ Icon, text }, index) => {
              const done = index < setupStep
              const current = index === setupStep
              return (
                <li
                  key={text}
                  aria-current={current ? 'step' : undefined}
                  className={`flex items-center gap-3 rounded-xl px-2.5 py-2 transition-colors ${current ? 'bg-derma-50' : ''}`}
                >
                  <span
                    className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full transition-colors ${
                      done || current ? 'bg-derma-100 text-[#7B2D8E]' : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <span
                    className={`flex-1 text-sm font-medium ${done || current ? 'text-gray-900' : 'text-gray-500'}`}
                  >
                    {text}
                  </span>
                  {done && (
                    <motion.span
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.2 }}
                      className="flex h-5 w-5 items-center justify-center rounded-full bg-[#7B2D8E] text-white"
                    >
                      <Check className="h-3 w-3" strokeWidth={3} aria-label="Done" />
                    </motion.span>
                  )}
                  {current && (
                    <span
                      aria-hidden="true"
                      className="h-5 w-5 animate-spin rounded-full border-2 border-derma-200 border-t-[#7B2D8E]"
                    />
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      </main>
    )
  }

  if (isLoading) {
    return <PageLoader label="Loading wallet..." />
  }

  // Never show an empty wallet page when the wallet did not load.
  if (loadFailed || !wallet) {
    return (
      <main className="min-h-screen bg-derma-50">
        <Header />
        <div className="mx-auto max-w-md px-4 py-16">
          <div className="rounded-3xl bg-white px-6 py-7 text-center" role="alert">
            <BrandButterfly className="mx-auto h-14 w-14 text-derma-200" />
            <h1 className="mt-3 text-lg font-semibold tracking-tight text-gray-900">
              We couldn&apos;t open your wallet
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-gray-600">
              Something went wrong on our side. Your balance is safe. Please try again.
            </p>
            <Button
              type="button"
              onClick={() => {
                setIsLoading(true)
                setAttempt((n) => n + 1)
              }}
              className="mt-4 h-11 gap-2 rounded-full bg-[#7B2D8E] px-6 text-sm font-semibold text-white shadow-none hover:bg-derma-800"
            >
              <RefreshCw className="h-4 w-4" />
              Try again
            </Button>
          </div>
        </div>
        <Footer />
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-derma-50 overflow-x-clip">
      <Header />
      
      {/* Notification Toast */}
      <AnimatePresence>
        {notification && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="fixed top-20 left-1/2 z-50 -translate-x-1/2 w-max max-w-[calc(100vw-2rem)]"
          >
            <div className={`flex items-center gap-3 rounded-2xl px-4 py-3 ${
              notification.type === 'success' 
                ? 'bg-derma-800 text-white'
                : notification.type === 'error'
                  ? 'bg-derma-900 font-semibold text-white'
                  : 'bg-derma-200 text-derma-900 font-semibold'
            }`}>
              {notification.type === 'success' && <CheckCircle className="h-5 w-5 flex-shrink-0" />}
              {notification.type === 'error' && <XCircle className="h-5 w-5 flex-shrink-0" />}
              {notification.type === 'warning' && <AlertCircle className="h-5 w-5 text-derma-900 flex-shrink-0 font-semibold" />}
              <span className="text-sm font-medium min-w-0 break-words">{notification.message}</span>
              <button 
                onClick={() => setNotification(null)}
                aria-label="Dismiss"
                className="ml-2 text-current opacity-60 hover:opacity-100 flex-shrink-0"
              >
                <XCircle className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      
      <div className="px-4 pb-8 pt-4 md:pt-6">
        <div className="mx-auto min-w-0 max-w-5xl">
          {/* Header */}
          <div className="mb-3.5 flex items-center justify-between gap-3 sm:mb-5">
            <div className="flex min-w-0 items-center gap-3">
              <Link
                href="/dashboard"
                className={HEADER_BUTTON}
                aria-label="Back to dashboard"
              >
                <ArrowLeft className="h-5 w-5" />
              </Link>
              <h1 className="truncate text-lg font-semibold tracking-tight text-gray-900 sm:text-xl">
                My Wallet
              </h1>
            </div>
            <div className="flex flex-shrink-0 items-center gap-2">
              <Link
                href="/dashboard/transactions"
                className={HEADER_BUTTON}
                aria-label="All history"
                title="All history"
              >
                <History className="h-5 w-5" />
              </Link>
              <Link
                href="/dashboard/settings?tab=wallet"
                className={HEADER_BUTTON}
                aria-label="Wallet Settings"
                title="Wallet Settings"
              >
                <Settings className="h-5 w-5" />
              </Link>
            </div>
          </div>

          <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr] lg:gap-4">
            {/* Wallet Card */}
            {wallet && (
              <WalletCard
                balance={wallet.balance}
                currency={wallet.currency}
                userName={userName}
                lastTransaction={lastTransaction ? {
                  type: lastTransaction.type,
                  amount: lastTransaction.amount,
                  date: formatWalletTransactionDate(lastTransaction.created_at),
                  description: lastTransaction.description,
                  paymentMethod: lastTransaction.payment_method,
                  status: lastTransaction.status,
                } : undefined}
                onInspectLastTransaction={
                  lastTransaction
                    ? () => setSelectedTransaction(lastTransaction)
                    : undefined
                }
                className="lg:col-start-1 lg:row-start-1"
              />
            )}

            <div className="min-w-0 space-y-3 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:space-y-4">
              {totals && <MoneySummary totals={totals} currency={wallet.currency || 'NGN'} />}

              {/* Budget Progress (if set) */}
              {totals && monthlyBudget && (
                <div className="rounded-2xl bg-white p-4">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="text-sm font-semibold text-gray-900">Monthly Budget</h2>
                    <span className="text-sm font-semibold tabular-nums text-[#7B2D8E]">
                      {Math.round(budgetUsed * 100)}%
                    </span>
                  </div>
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-derma-100">
                    <div
                      className={`h-full rounded-full transition-all ${
                        budgetUsed >= 0.9
                          ? 'bg-derma-950'
                          : budgetUsed >= 0.75
                            ? 'bg-derma-800'
                            : 'bg-[#7B2D8E]'
                      }`}
                      style={{ width: `${Math.min(budgetUsed * 100, 100)}%` }}
                    />
                  </div>
                  <p className="mt-2 text-xs tabular-nums text-gray-600">
                    {formatWalletCurrency(totals.spentThisMonth)} of {formatWalletCurrency(monthlyBudget)} used this month
                  </p>
                </div>
              )}
            </div>

            {/* Recent Transactions */}
            <div className="min-w-0 self-start rounded-2xl bg-white lg:col-start-1 lg:row-start-2">
              <div className="flex min-w-0 items-center justify-between gap-2 px-4 pt-1.5 sm:px-6 sm:pt-2.5">
                <h2 className="truncate text-[15px] font-semibold text-gray-900">Recent Transactions</h2>
                {transactions.length > 0 && (
                  <Link
                    href="/dashboard/transactions"
                    className="inline-flex min-h-11 flex-shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-[#7B2D8E] hover:text-derma-800"
                  >
                    View all
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
              </div>

              <TransactionList
                transactions={transactions}
                showLoadMore={transactions.length >= 10}
                onLoadMore={loadMoreTransactions}
                emptyMessage="No transactions yet"
                selectedTransaction={selectedTransaction}
                onSelectTransaction={setSelectedTransaction}
              />
            </div>
          </div>
        </div>
      </div>
      
      <Footer />
      
      <FundWalletModal
        open={fundModalOpen}
        onOpenChange={setFundModalOpen}
        currentBalance={wallet?.balance || 0}
        defaultAmount={fundAmount}
      />
    </main>
  )
}

export default function WalletDashboardPage() {
  // Admin kill switch — when "Customer wallet" is OFF in
  // /admin/features the entire dashboard wallet route shows the
  // friendly "currently unavailable" screen instead of the funding
  // flow. Defaults to TRUE on first paint (see useFeatureFlag) so
  // existing users don't see a flash of the unavailable screen.
  const walletEnabled = useFeatureFlag('wallet')
  if (!walletEnabled) {
    return (
      <>
        <Header />
        <FeatureUnavailable
          title="Wallet is paused"
          body="Wallet funding and payments are temporarily turned off. You can still book and pay with cards or transfers — your existing balance stays safe."
        />
        <Footer />
      </>
    )
  }
  return (
    <Suspense fallback={<PageLoader label="Loading wallet..." />}>
      <WalletDashboardContent />
    </Suspense>
  )
}
