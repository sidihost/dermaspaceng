import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Clock,
  Gift,
  Plus,
  RotateCcw,
  XCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  formatPaymentChannel,
  formatWalletCurrency,
  parseTransactionSummary,
  type WalletTransactionItem,
} from '@/lib/wallet-ui'
import type { WalletTotals } from '@/lib/wallet'

type TransactionKind = Pick<WalletTransactionItem, 'type' | 'description'>

/** One icon per kind of payment, shared by the card, both lists and the detail sheet. */
export function TransactionIcon({
  type,
  description,
  className = 'h-5 w-5',
}: TransactionKind & { className?: string }) {
  const text = (description ?? '').toLowerCase()
  const Icon = text.includes('wallet funding')
    ? Plus
    : text.includes('gift card')
      ? Gift
      : text.includes('booking') || text.includes('appointment')
        ? Calendar
        : type === 'credit'
          ? ArrowDownLeft
          : type === 'refund'
            ? RotateCcw
            : ArrowUpRight
  return <Icon className={className} aria-hidden="true" />
}

const STATUS: Record<
  WalletTransactionItem['status'],
  { label: string; Icon: typeof Clock; className: string }
> = {
  completed: { label: 'Completed', Icon: CheckCircle2, className: 'text-gray-500' },
  pending: {
    label: 'Pending',
    Icon: Clock,
    className: 'rounded-full bg-derma-100 px-2 py-0.5 font-semibold text-derma-800',
  },
  failed: {
    label: 'Failed',
    Icon: XCircle,
    className: 'rounded-full bg-derma-800 px-2 py-0.5 font-semibold text-white',
  },
  cancelled: { label: 'Cancelled', Icon: AlertCircle, className: 'text-gray-500' },
}

export function TransactionStatus({
  status,
  className,
}: {
  status: WalletTransactionItem['status']
  className?: string
}) {
  const { label, Icon, className: tone } = STATUS[status]
  return (
    <span
      className={cn(
        'inline-flex flex-shrink-0 items-center gap-1 whitespace-nowrap text-[13px] font-medium',
        tone,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  )
}

/** Money that never moved is greyed and struck through, so it cannot read as received. */
export function transactionAmountTone({
  type,
  status,
}: Pick<WalletTransactionItem, 'type' | 'status'>): string {
  if (status === 'failed' || status === 'cancelled')
    return 'text-gray-500 line-through'
  return type === 'debit' ? 'text-gray-900' : 'text-[#7B2D8E]'
}

export function transactionSign(type: WalletTransactionItem['type']): string {
  return type === 'debit' ? '\u2212' : '+'
}

/** The inside of a transaction row. The caller supplies the button or link around it. */
export function TransactionRowContent({
  transaction: tx,
  date,
  showChevron = true,
}: {
  transaction: WalletTransactionItem
  date: string
  showChevron?: boolean
}) {
  const parsed = parseTransactionSummary(
    tx.description,
    tx.type,
    tx.payment_reference || tx.reference,
  )
  // The second line already names the channel, so the title need not repeat it.
  const title =
    tx.payment_method && /^wallet funding via /i.test(parsed.title)
      ? 'Wallet funding'
      : parsed.title
  return (
    <span className="flex w-full min-w-0 items-center gap-3">
      <span
        className={cn(
          'flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full',
          tx.type === 'debit'
            ? 'bg-gray-100 text-gray-700'
            : 'bg-derma-100 text-[#7B2D8E]',
        )}
      >
        <TransactionIcon type={tx.type} description={tx.description} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-start justify-between gap-3">
          <span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug text-gray-900 [overflow-wrap:anywhere]">
            {title}
          </span>
          <span
            className={cn(
              'flex-shrink-0 whitespace-nowrap text-[15px] font-semibold tabular-nums',
              transactionAmountTone(tx),
            )}
          >
            {transactionSign(tx.type)}
            {tx.formattedAmount || formatWalletCurrency(tx.amount, tx.currency)}
          </span>
        </span>
        <span className="mt-1 flex min-w-0 items-center justify-between gap-3">
          <span className="min-w-0 text-[13px] text-gray-600">
            {date} &middot; {formatPaymentChannel(tx.payment_method).replace('Card / ', '')}
          </span>
          <TransactionStatus status={tx.status} />
        </span>
        {parsed.referenceTag && (
          <span className="mt-0.5 hidden break-all font-mono text-xs text-gray-500 sm:block">
            {parsed.referenceTag}
          </span>
        )}
      </span>
      {showChevron && (
        <ChevronRight
          className="hidden h-4 w-4 flex-shrink-0 text-gray-400 sm:block"
          aria-hidden="true"
        />
      )}
    </span>
  )
}

/** All-time completed money in and money spent, side by side. */
export function MoneySummary({
  totals,
  currency = 'NGN',
  className,
}: {
  totals: Pick<WalletTotals, 'moneyIn' | 'moneyInCount' | 'spent' | 'spentCount'>
  currency?: string
  className?: string
}) {
  const sides = [
    { label: 'Money in', value: totals.moneyIn, note: `${totals.moneyInCount} ${totals.moneyInCount === 1 ? 'deposit' : 'deposits'}, all time`, Icon: ArrowDownLeft, tone: 'bg-derma-100 text-[#7B2D8E]' },
    { label: 'Spent', value: totals.spent, note: `${totals.spentCount} ${totals.spentCount === 1 ? 'payment' : 'payments'}, all time`, Icon: ArrowUpRight, tone: 'bg-gray-100 text-gray-700' },
  ]
  return (
    <dl className={cn('grid grid-cols-2 divide-x divide-gray-100 rounded-2xl bg-white py-3.5', className)}>
      {sides.map(({ label, value, note, Icon, tone }) => (
        <div key={label} className="min-w-0 px-4">
          <dt className="flex items-center gap-2 text-xs font-medium text-gray-600">
            <span className={cn('flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full', tone)}>
              <Icon className="h-3 w-3" aria-hidden="true" />
            </span>
            {label}
          </dt>
          <dd className="mt-1.5 text-base font-semibold leading-tight tracking-tight tabular-nums text-gray-900 [overflow-wrap:anywhere] sm:text-lg">
            {formatWalletCurrency(value, currency)}
          </dd>
          <dd className="mt-0.5 text-xs text-gray-600">{note}</dd>
        </div>
      ))}
    </dl>
  )
}
