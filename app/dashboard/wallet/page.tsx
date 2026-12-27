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
  Settings, 
  TrendingUp, 
  TrendingDown,
  CheckCircle,
  XCircle,
  AlertCircle,
  Wallet,
  ShieldCheck,
  Droplets,
  Flower2,
  ArrowRight,
  History
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import PageLoader from '@/components/shared/page-loader'
import {
  computeWalletStats,
  formatWalletCurrency,
  formatWalletTransactionDate,
} from '@/lib/wallet-ui'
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

// Onboarding messages for new wallet setup with spa-themed icons
const onboardingMessages = [
  { icon: Wallet, text: "Setting up your wallet...", subtext: "This will only take a moment" },
  { icon: ShieldCheck, text: "Securing your account...", subtext: "Adding encryption layers" },
  { icon: Droplets, text: "Personalizing experience...", subtext: "Almost there" },
  { icon: Flower2, text: "Welcome to Dermaspace Wallet!", subtext: "Your spa wallet is ready" },
]

function WalletDashboardContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [isLoading, setIsLoading] = useState(true)
  const [isNewUser, setIsNewUser] = useState(false)
  const [onboardingStep, setOnboardingStep] = useState(0)
  const [wallet, setWallet] = useState<Wallet | null>(null)
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [settings, setSettings] = useState<WalletSettings | null>(null)
  const [fundModalOpen, setFundModalOpen] = useState(false)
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
    const fundAmount = searchParams.get('fund')
    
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
    
    // Open fund modal if fund param is present
    if (fundAmount) {
      setFundModalOpen(true)
    }
    
    // Clear URL params
    if (success || error || fundAmount) {
      window.history.replaceState({}, '', '/dashboard/wallet')
    }
  }, [searchParams])

  useEffect(() => {
    const fetchWalletData = async () => {
      try {
        const reqOpts: RequestInit = { credentials: 'include', cache: 'no-store' }
        // Fetch user data
        const authRes = await fetch('/api/auth/me', reqOpts)
        if (authRes.status === 401) {
          clearCachedUser()
          router.replace('/signin?redirect=/dashboard/wallet')
          return
        }
        if (authRes.ok) {
          const authData = await authRes.json()
          if (!authData?.user) {
            clearCachedUser()
            router.replace('/signin?redirect=/dashboard/wallet')
            return
          }
          setUserName(`${authData.user.firstName} ${authData.user.lastName}`)
        }

        // Check if user has already seen wallet onboarding from database
        const onboardingRes = await fetch('/api/wallet/onboarding', reqOpts)
        const onboardingData = onboardingRes.ok ? await onboardingRes.json() : { hasSeenOnboarding: true }

        if (!onboardingData.hasSeenOnboarding) {
          // Check if this is a new user (no wallet transactions)
          const checkRes = await fetch('/api/wallet/transactions?limit=1', reqOpts)
          const checkData = checkRes.ok ? await checkRes.json() : { transactions: [] }
          const isFirstTime = !checkData.transactions || checkData.transactions.length === 0

          if (isFirstTime) {
            // Show onboarding for new users
            setIsNewUser(true)
            setIsLoading(false)

            // Progress through onboarding steps
            for (let i = 0; i < onboardingMessages.length; i++) {
              await new Promise(resolve => setTimeout(resolve, i === 0 ? 600 : 900))
              setOnboardingStep(i)
            }

            // Wait a moment on the final step
            await new Promise(resolve => setTimeout(resolve, 1000))
            setIsNewUser(false)

            // Mark onboarding as seen in database
            await fetch('/api/wallet/onboarding', { method: 'POST', credentials: 'include' })
          }
        }

        // Fetch wallet data
        const res = await fetch('/api/wallet', reqOpts)
        if (res.ok) {
          const data = await res.json()
          setWallet(data.wallet)
          setTransactions(data.transactions)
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
          clearCachedUser()
          router.replace('/signin?redirect=/dashboard/wallet')
        }
      } catch (error) {
        console.error('Failed to fetch wallet data:', error)
      } finally {
        setIsLoading(false)
      }
    }

    fetchWalletData()
  }, [router])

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

  // Calculate stats
  const { totalFunded: totalCredits, totalSpent: totalDebits, fundedCount, spentCount } =
    computeWalletStats(transactions)

  const lastTransaction = transactions[0]

  // New user onboarding screen — premium, brand-forward
  if (isNewUser) {
    const CurrentIcon = onboardingMessages[onboardingStep].icon
    return (
      <div className="relative min-h-screen bg-white flex items-center justify-center px-4 py-10">
        <div className="relative w-full max-w-md">
          {/* Card */}
          <div className="relative rounded-[28px] bg-white border border-gray-200 p-7 sm:p-10 text-center">
            {/* Icon cluster with orbiting rings */}
            <div className="relative mx-auto mb-7 h-28 w-28 sm:h-32 sm:w-32">
              {/* Outer rotating ring */}
              <motion.div
                aria-hidden="true"
                className="absolute inset-0 rounded-full border-2 border-[#7B2D8E]/20 border-t-[#7B2D8E]"
                animate={{ rotate: 360 }}
                transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
              />
              {/* Inner softer ring */}
              <div
                aria-hidden="true"
                className="absolute inset-2 rounded-full border border-[#7B2D8E]/15"
              />
              {/* Dotted orbit */}
              <div
                aria-hidden="true"
                className="absolute inset-4 rounded-full border border-dashed border-[#7B2D8E]/20"
              />

              {/* Icon badge */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={onboardingStep}
                  initial={{ scale: 0.7, opacity: 0, y: 6 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.9, opacity: 0, y: -6 }}
                  transition={{ type: 'spring', stiffness: 220, damping: 22 }}
                  className="absolute inset-0 flex items-center justify-center"
                >
                  <div className="relative h-16 w-16 sm:h-20 sm:w-20 rounded-2xl bg-[#7B2D8E] flex items-center justify-center">
                    <CurrentIcon className="relative w-8 h-8 sm:w-9 sm:h-9 text-white" />
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Tiny accent dots */}
              <motion.span
                aria-hidden="true"
                className="absolute right-1 top-2 h-1.5 w-1.5 rounded-full bg-[#7B2D8E]"
                animate={{ opacity: [0.2, 1, 0.2], scale: [0.8, 1.2, 0.8] }}
                transition={{ duration: 2, repeat: Infinity }}
              />
              <motion.span
                aria-hidden="true"
                className="absolute left-2 bottom-3 h-1 w-1 rounded-full bg-[#7B2D8E]/60"
                animate={{ opacity: [0.3, 1, 0.3], scale: [0.8, 1.3, 0.8] }}
                transition={{ duration: 2.4, repeat: Infinity, delay: 0.4 }}
              />
            </div>

            {/* Step label */}
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="text-[10px] sm:text-[11px] font-semibold tracking-[0.24em] uppercase text-[#7B2D8E] mb-2"
            >
              Step {onboardingStep + 1} of {onboardingMessages.length}
            </motion.p>

            {/* Headline + subtext */}
            <AnimatePresence mode="wait">
              <motion.div
                key={`text-${onboardingStep}`}
                initial={{ y: 10, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={{ y: -6, opacity: 0 }}
                transition={{ duration: 0.25 }}
              >
                <h2 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight text-balance">
                  {onboardingMessages[onboardingStep].text}
                </h2>
                <p className="mt-2 text-sm text-gray-500 leading-relaxed text-pretty max-w-xs mx-auto">
                  {onboardingMessages[onboardingStep].subtext}
                </p>
              </motion.div>
            </AnimatePresence>

            {/* Smooth progress bar */}
            <div className="mt-7 relative h-1.5 w-full rounded-full bg-gray-100 overflow-hidden">
              <motion.div
                className="absolute inset-y-0 left-0 rounded-full bg-[#7B2D8E]"
                initial={false}
                animate={{
                  width: `${((onboardingStep + 1) / onboardingMessages.length) * 100}%`,
                }}
                transition={{ duration: 0.6, ease: 'easeOut' }}
              />
            </div>

            {/* Step dots */}
            <div className="mt-4 flex items-center justify-center gap-2">
              {onboardingMessages.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all duration-500 ${
                    idx <= onboardingStep
                      ? 'w-6 bg-[#7B2D8E]'
                      : 'w-1.5 bg-gray-200'
                  }`}
                />
              ))}
            </div>
          </div>

          {/* Branding */}
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="mt-6 flex items-center justify-center gap-2"
          >
            <div className="h-6 w-6 rounded-lg bg-[#7B2D8E]/10 flex items-center justify-center">
              <Droplets className="w-3.5 h-3.5 text-[#7B2D8E]" />
            </div>
            <span className="text-xs text-gray-500 font-medium tracking-wide">
              Dermaspace Wallet
            </span>
          </motion.div>
        </div>
      </div>
    )
  }

  if (isLoading) {
    return <PageLoader label="Loading wallet..." />
  }

  return (
    <main className="min-h-screen bg-muted/30 overflow-x-clip">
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
            <div className={`flex items-center gap-3 rounded-xl px-4 py-3 ${
              notification.type === 'success' 
                ? 'bg-[#F7F2FA] text-[#5A1D6A] border border-[#7B2D8E]/25'
                : notification.type === 'error'
                  ? 'bg-[#F7F2FA] text-[#7B2D8E] border border-[#7B2D8E]/25'
                  : 'bg-derma-100 text-derma-900 border border-derma-400 font-semibold'
            }`}>
              {notification.type === 'success' && <CheckCircle className="h-5 w-5 text-[#7B2D8E] flex-shrink-0" />}
              {notification.type === 'error' && <XCircle className="h-5 w-5 text-[#7B2D8E] flex-shrink-0" />}
              {notification.type === 'warning' && <AlertCircle className="h-5 w-5 text-derma-900 flex-shrink-0 font-semibold" />}
              <span className="text-sm font-medium min-w-0 break-words">{notification.message}</span>
              <button 
                onClick={() => setNotification(null)}
                className="ml-2 text-current opacity-60 hover:opacity-100 flex-shrink-0"
              >
                <XCircle className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      
      <div className="py-6 md:py-8 px-4">
        <div className="max-w-4xl mx-auto min-w-0">
          {/* Header */}
          <div className="flex items-center justify-between gap-3 mb-5 sm:mb-6">
            <div className="flex items-center gap-3 min-w-0">
              <Link 
                href="/dashboard"
                className="flex h-11 w-11 items-center justify-center rounded-full bg-white border border-gray-200 hover:bg-[#F7F2FA] hover:border-[#7B2D8E]/30 transition-colors flex-shrink-0"
                aria-label="Back to dashboard"
              >
                <ArrowLeft className="h-5 w-5 text-gray-900" />
              </Link>
              <div className="min-w-0">
                <h1 className="text-lg sm:text-xl font-bold text-gray-900 truncate">My Wallet</h1>
                <p className="text-xs sm:text-sm text-gray-500 truncate">
                  <span className="sm:hidden">NGN Balance</span>
                  <span className="hidden sm:inline">Manage your Dermaspace balance</span>
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-shrink-0">
              <Link
                href="/dashboard/transactions"
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-white border border-gray-200 px-3 sm:px-3.5 text-xs sm:text-sm font-medium text-gray-700 hover:border-[#7B2D8E]/30 hover:text-[#7B2D8E] transition-colors whitespace-nowrap"
              >
                <History className="h-4 w-4" />
                <span className="hidden sm:inline">All history</span>
                <span className="sm:hidden">History</span>
              </Link>
              <Link href="/dashboard/settings?tab=wallet" aria-label="Wallet Settings">
                <Button variant="outline" size="icon" title="Wallet Settings" className="h-11 w-11 rounded-xl border-gray-200 bg-white hover:bg-[#F7F2FA] hover:border-[#7B2D8E]/30">
                  <Settings className="h-4 w-4 text-gray-700" />
                </Button>
              </Link>
            </div>
          </div>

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
              className="mb-4 sm:mb-6"
            />
          )}

          {/* Stats */}
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5 mb-4 sm:mb-5">
            <div className="min-w-0 rounded-xl bg-white border border-gray-200 p-2.5 sm:p-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F7F2FA] border border-[#7B2D8E]/15 flex-shrink-0">
                  <TrendingUp className="h-4 w-4 text-[#7B2D8E]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] text-gray-500 truncate">Total Funded</p>
                  <p className="text-sm sm:text-base font-bold text-gray-900 truncate tabular-nums">
                    {formatWalletCurrency(totalCredits, wallet?.currency || 'NGN')}
                  </p>
                  <p className="text-[10.5px] text-gray-400 truncate">
                    {fundedCount} {fundedCount === 1 ? 'deposit' : 'deposits'}
                  </p>
                </div>
              </div>
            </div>
            <div className="min-w-0 rounded-xl bg-white border border-gray-200 p-2.5 sm:p-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-100 border border-gray-200/80 flex-shrink-0">
                  <TrendingDown className="h-4 w-4 text-gray-700" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[11px] text-gray-500 truncate">Total Spent</p>
                  <p className="text-sm sm:text-base font-bold text-gray-900 truncate tabular-nums">
                    {formatWalletCurrency(totalDebits, wallet?.currency || 'NGN')}
                  </p>
                  <p className="text-[10.5px] text-gray-400 truncate">
                    {spentCount} {spentCount === 1 ? 'payment' : 'payments'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Budget Progress (if set) */}
          {settings?.monthly_budget && (
            <div className="rounded-2xl bg-white border border-gray-200 p-4 mb-4 sm:mb-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-3">
                <h3 className="font-semibold text-gray-900">Monthly Budget</h3>
                <span className="text-xs sm:text-sm text-gray-500 tabular-nums">
                  {formatWalletCurrency(totalDebits)} / {formatWalletCurrency(settings.monthly_budget)}
                </span>
              </div>
              <div className="h-2 rounded-full bg-gray-100 overflow-hidden">
                <div 
                  className={`h-full rounded-full transition-all ${
                    (totalDebits / settings.monthly_budget) >= 0.9 
                      ? 'bg-derma-2000'
                      : (totalDebits / settings.monthly_budget) >= 0.75 
                        ? 'bg-derma-1000'
                        : 'bg-[#7B2D8E]'
                  }`}
                  style={{ width: `${Math.min((totalDebits / settings.monthly_budget) * 100, 100)}%` }}
                />
              </div>
              <p className="mt-2 text-xs text-gray-500">
                {Math.round((totalDebits / settings.monthly_budget) * 100)}% of budget used this month
              </p>
            </div>
          )}

          {/* Recent Transactions */}
          <div className="min-w-0 overflow-hidden rounded-2xl bg-white border border-gray-200">
            <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 sm:py-4 border-b border-gray-100 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#F7F2FA] text-[#7B2D8E] font-bold text-xs flex-shrink-0">₦</span>
                <h2 className="font-semibold text-gray-900 truncate">Recent Transactions</h2>
                {transactions.length > 0 && (
                  <span className="hidden sm:inline text-xs text-gray-400 tabular-nums whitespace-nowrap">
                    &middot; {transactions.length}
                  </span>
                )}
              </div>
              {transactions.length > 0 && (
                <Link
                  href="/dashboard/transactions"
                  className="inline-flex items-center gap-1 text-xs sm:text-sm font-medium text-[#7B2D8E] hover:text-[#5A1D6A] whitespace-nowrap flex-shrink-0"
                >
                  <span>View all</span>
                  <ArrowRight className="h-3.5 w-3.5" />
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
      
      <Footer />
      
      <FundWalletModal
        open={fundModalOpen}
        onOpenChange={setFundModalOpen}
        currentBalance={wallet?.balance || 0}
        defaultAmount={10000}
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
