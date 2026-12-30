'use client'

/**
 * TransactionDetailSheet — bottom sheet that opens when a customer
 * taps any transaction row (wallet page + transactions history).
 *
 * Shows the full story of the payment: amount, status, channel,
 * timestamps, copyable references and — for failed / cancelled
 * payments — the human-readable reason plus a "Try again" path.
 */

import { useState } from 'react'
import Link from 'next/link'
import {
  Wallet,
  CreditCard,
  Landmark,
  Banknote,
  Check,
  Copy,
  RefreshCw,
  ArrowRight,
  Download,
  Image as ImageIcon,
  Printer,
  Loader2,
} from 'lucide-react'
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from '@/components/ui/drawer'
import { cn } from '@/lib/utils'
import {
  downloadTransactionReceiptImage,
  downloadTransactionReceiptPdf,
  resolveTransactionGiftCard,
} from '@/lib/receipt-pdf'
import { BrandButterfly } from '@/components/shared/brand-butterfly'
import {
  TransactionIcon,
  TransactionStatus,
  transactionAmountTone,
  transactionSign,
} from './transaction-visuals'
import { GiftCardPreview } from '@/components/gift-cards/gift-card-preview'
import {
  findGiftCardDesignById,
  findGiftCardFontById,
} from '@/lib/gift-card-templates'

export interface TransactionDetail {
  id: number | string
  type: 'credit' | 'debit' | 'refund'
  amount: number
  currency: string
  status: 'pending' | 'completed' | 'failed' | 'cancelled'
  payment_method: 'wallet' | 'paystack' | 'bank_transfer' | 'cash'
  payment_reference?: string | null
  reference?: string | null
  paystack_reference?: string | null
  description: string | null
  error_message?: string | null
  created_at: string
  updated_at?: string
  formattedAmount?: string
  metadata?: Record<string, unknown> | null
  invoice?: {
    id: number | string
    invoice_number: string
    amount?: number
    status: string
  } | null
  giftCard?: {
    recipient_name?: string
    recipient_email?: string | null
    sender_name?: string | null
    occasion?: string | null
    design?: string | null
    design_name?: string | null
    font?: string | null
    font_name?: string | null
    personal_message?: string | null
    delivery_method?: string | null
    delivery_date?: string | null
    status?: string | null
    payment_status?: string | null
    invoice_number?: string | null
    recipient_notified_at?: string | null
  } | null
  /** Present when this payment funded an appointment (matched by
   *  the shared DS_ payment reference). Lets receipt surfaces show
   *  the real service, date, and time. */
  booking?: TransactionBooking | null
  customer?: {
    id: string
    name: string
    email: string
  } | null
}

export interface TransactionBooking {
  id: string
  booking_reference: string
  location_name: string
  location_address?: string | null
  /** 'YYYY-MM-DD' */
  appointment_date: string
  /** 'HH:MM' 24-hour */
  appointment_time: string
  /** minutes */
  total_duration: number
  status: string
  services?: { treatment_name: string; duration: number }[]
}

interface TransactionDetailSheetProps {
  transaction: TransactionDetail | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

function formatCurrency(value: number, currency = 'NGN') {
  return new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value)
}

function formatDateTime(dateString: string) {
  return new Date(dateString).toLocaleString('en-NG', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

const STATUS_NOTE: Partial<Record<TransactionDetail['status'], string>> = {
  pending:
    'Waiting for confirmation from your bank. Your wallet will be credited automatically once it clears.',
  cancelled:
    'This payment was cancelled before it completed. No money left your account.',
}

const ACTION =
  'inline-flex h-11 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E] disabled:opacity-60'
const PRIMARY = `${ACTION} bg-[#7B2D8E] text-white hover:bg-derma-800`
const SOFT = `${ACTION} bg-derma-100 text-[#7B2D8E] hover:bg-derma-200`
const QUIET = `${ACTION} text-gray-700 hover:bg-gray-100`

function methodLabel(method: TransactionDetail['payment_method']) {
  switch (method) {
    case 'paystack':
      return 'Card / Paystack'
    case 'bank_transfer':
      return 'Bank Transfer'
    case 'wallet':
      return 'Wallet'
    case 'cash':
      return 'Cash'
  }
}

function MethodIcon({
  method,
  className,
}: {
  method: TransactionDetail['payment_method']
  className?: string
}) {
  const cls = className || 'h-4 w-4'
  if (method === 'bank_transfer') return <Landmark className={cls} />
  if (method === 'cash') return <Banknote className={cls} />
  if (method === 'wallet') return <Wallet className={cls} />
  return <CreditCard className={cls} />
}

export function TransactionDetailSheet({
  transaction: tx,
  open,
  onOpenChange,
}: TransactionDetailSheetProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null)
  const [downloadingPdf, setDownloadingPdf] = useState(false)
  const [downloadingImage, setDownloadingImage] = useState(false)

  if (!tx) return null

  const effectiveGiftCard = resolveTransactionGiftCard(tx)
  const resolvedGiftCardDesign = effectiveGiftCard
    ? findGiftCardDesignById(
        effectiveGiftCard.design || effectiveGiftCard.design_name,
      )
    : null
  const resolvedGiftCardFont = effectiveGiftCard
    ? findGiftCardFontById(
        effectiveGiftCard.font || effectiveGiftCard.font_name,
      )
    : null
  const reference = tx.payment_reference || tx.reference || ''
  const canRetry =
    tx.type === 'credit' &&
    (tx.status === 'failed' || tx.status === 'cancelled')

  const handleDownloadPdf = async () => {
    if (downloadingPdf) return
    setDownloadingPdf(true)
    try {
      await downloadTransactionReceiptPdf(tx)
    } catch {
      // best effort
    } finally {
      setDownloadingPdf(false)
    }
  }

  const handleDownloadImage = async () => {
    if (downloadingImage) return
    setDownloadingImage(true)
    try {
      await downloadTransactionReceiptImage(tx)
    } catch {
      // best effort
    } finally {
      setDownloadingImage(false)
    }
  }

  const copy = async (value: string, field: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopiedField(field)
      setTimeout(() => setCopiedField(null), 2000)
    } catch {
      // clipboard unavailable — ignore
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[90dvh] border-0 data-[vaul-drawer-direction=bottom]:rounded-t-3xl data-[vaul-drawer-direction=bottom]:border-t-0">
        <div className="mx-auto w-full max-w-md overflow-y-auto px-4 pb-6">
          <div className="mt-3 overflow-hidden rounded-3xl bg-derma-50">
            <DrawerHeader className="relative gap-0 overflow-hidden bg-derma-100 px-5 py-4 text-center md:gap-0 md:text-center">
              <BrandButterfly className="pointer-events-none absolute -right-5 -top-5 h-28 w-28 rotate-6 text-derma-200" />
              <span className="relative mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[#7B2D8E] text-white">
                <TransactionIcon
                  type={tx.type}
                  description={effectiveGiftCard ? 'gift card' : tx.description}
                />
              </span>

              <DrawerTitle className="relative mt-2 text-sm font-medium text-gray-700 text-balance break-words [overflow-wrap:anywhere]">
                {tx.description ||
                  (tx.type === 'credit'
                    ? 'Wallet funding'
                    : tx.type === 'refund'
                      ? 'Refund'
                      : 'Payment')}
              </DrawerTitle>
              <DrawerDescription className="sr-only">
                Transaction details
              </DrawerDescription>

              <p
                className={cn(
                  'relative mt-1 text-4xl font-semibold leading-tight tracking-tight tabular-nums [overflow-wrap:anywhere]',
                  transactionAmountTone(tx),
                )}
              >
                {transactionSign(tx.type)}
                {tx.formattedAmount ?? formatCurrency(tx.amount, tx.currency)}
              </p>

              <div className="relative mt-2 flex justify-center">
                <TransactionStatus
                  status={tx.status}
                  className={cn(
                    'rounded-full px-3 py-1 font-semibold',
                    tx.status !== 'failed' && 'bg-white text-derma-800',
                  )}
                />
              </div>
            </DrawerHeader>

            {effectiveGiftCard &&
              resolvedGiftCardDesign &&
              resolvedGiftCardFont && (
                <div className="p-4 pb-1">
                  <GiftCardPreview
                    design={resolvedGiftCardDesign}
                    amountText={
                      tx.formattedAmount ?? formatCurrency(tx.amount, tx.currency)
                    }
                    recipientName={effectiveGiftCard.recipient_name}
                    senderName={effectiveGiftCard.sender_name}
                    occasion={effectiveGiftCard.occasion}
                    fontClassName={resolvedGiftCardFont.className}
                    showStack={false}
                  />
                </div>
              )}

            {/* Details */}
            <div className="px-1 py-2">
              <Row label="Payment method">
                <span className="inline-flex items-center gap-1.5 text-gray-900">
                  <MethodIcon method={tx.payment_method} />
                  {methodLabel(tx.payment_method)}
                </span>
              </Row>
              <Row label="Type">
                <span className="capitalize text-gray-900">{tx.type}</span>
              </Row>
              <Row label="Date">
                <span className="text-gray-900 text-right tabular-nums">
                  {formatDateTime(tx.created_at)}
                </span>
              </Row>
              {reference && (
                <Row label="Reference">
                  <button
                    type="button"
                    onClick={() => copy(reference, 'ref')}
                    className="inline-flex items-center gap-1.5 font-mono text-[13px] text-gray-900 hover:text-[#7B2D8E] transition-colors min-w-0"
                    aria-label="Copy reference"
                  >
                    <span className="break-all text-right">{reference}</span>
                    {copiedField === 'ref' ? (
                      <Check className="h-3.5 w-3.5 text-[#7B2D8E] flex-shrink-0" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 flex-shrink-0" />
                    )}
                  </button>
                </Row>
              )}
              {tx.paystack_reference && tx.paystack_reference !== reference && (
                <Row label="Processor ref">
                  <button
                    type="button"
                    onClick={() => copy(tx.paystack_reference!, 'psref')}
                    className="inline-flex items-center gap-1.5 font-mono text-[13px] text-gray-900 hover:text-[#7B2D8E] transition-colors min-w-0"
                    aria-label="Copy processor reference"
                  >
                    <span className="break-all text-right">
                      {tx.paystack_reference}
                    </span>
                    {copiedField === 'psref' ? (
                      <Check className="h-3.5 w-3.5 text-[#7B2D8E] flex-shrink-0" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 flex-shrink-0" />
                    )}
                  </button>
                </Row>
              )}
              {tx.invoice?.invoice_number && (
                <Row label="Invoice no.">
                  <button
                    type="button"
                    onClick={() => copy(tx.invoice!.invoice_number, 'inv')}
                    className="inline-flex items-center gap-1.5 font-mono text-[13px] text-gray-900 hover:text-[#7B2D8E] transition-colors min-w-0"
                    aria-label="Copy invoice number"
                  >
                    <span className="break-all text-right">
                      {tx.invoice.invoice_number}
                    </span>
                    {copiedField === 'inv' ? (
                      <Check className="h-3.5 w-3.5 text-[#7B2D8E] flex-shrink-0" />
                    ) : (
                      <Copy className="h-3.5 w-3.5 flex-shrink-0" />
                    )}
                  </button>
                </Row>
              )}
              {effectiveGiftCard?.recipient_name && (
                <Row label="Recipient">
                  <span className="text-gray-900 text-right [overflow-wrap:anywhere]">
                    {effectiveGiftCard.recipient_name}
                    {effectiveGiftCard.occasion
                      ? ` · ${effectiveGiftCard.occasion}`
                      : ''}
                  </span>
                </Row>
              )}
            </div>
          </div>

          {/* Contextual note for pending / cancelled / failed */}
          {(tx.status === 'pending' || tx.status === 'cancelled') && (
            <p className="mt-3 rounded-2xl bg-derma-50 px-4 py-3 text-sm text-gray-700 leading-relaxed text-pretty">
              {tx.status === 'pending' && tx.type === 'debit'
                ? 'Waiting for confirmation from Paystack. Your order will be finalized automatically once payment clears.'
                : STATUS_NOTE[tx.status]}
            </p>
          )}
          {tx.status === 'failed' && tx.error_message && (
            <p className="mt-3 rounded-2xl bg-derma-50 px-4 py-3 text-sm font-medium text-derma-900 leading-relaxed text-pretty">
              {tx.error_message}
            </p>
          )}

          {/* Actions */}
          <div className="mt-4 flex flex-col gap-2">
            {tx.status === 'pending' && reference && (
              <Link
                href={`/dashboard/wallet/payment-status?reference=${encodeURIComponent(reference)}`}
                onClick={() => onOpenChange(false)}
                className={PRIMARY}
              >
                <RefreshCw className="h-4 w-4" />
                Check payment status
              </Link>
            )}
            {canRetry && (
              <Link
                href={`/dashboard/wallet?fund=${tx.amount}`}
                onClick={() => onOpenChange(false)}
                className={PRIMARY}
              >
                <RefreshCw className="h-4 w-4" />
                Try again
              </Link>
            )}
            {tx.status === 'completed' && reference && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadImage}
                    disabled={downloadingImage}
                    className={SOFT}
                  >
                    {downloadingImage ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <ImageIcon className="h-4 w-4" />
                    )}
                    <span>{downloadingImage ? 'Saving…' : 'Image'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadPdf}
                    disabled={downloadingPdf}
                    className={PRIMARY}
                  >
                    {downloadingPdf ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Download className="h-4 w-4" />
                    )}
                    <span>{downloadingPdf ? 'Saving…' : 'PDF'}</span>
                  </button>
                  <Link
                    href={`/dashboard/transactions/${encodeURIComponent(reference)}?print=1`}
                    onClick={() => onOpenChange(false)}
                    className={SOFT}
                  >
                    <Printer className="h-4 w-4" />
                    <span>Print</span>
                  </Link>
                </div>
                <Link
                  href={`/dashboard/transactions/${encodeURIComponent(reference)}`}
                  onClick={() => onOpenChange(false)}
                  className={SOFT}
                >
                  View full receipt &amp; invoice
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </>
            )}
            {tx.status === 'completed' && (
              <Link
                href="/dashboard/transactions"
                onClick={() => onOpenChange(false)}
                className={QUIET}
              >
                View all transactions
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>

          <p className="mt-3 text-center text-xs leading-relaxed text-gray-600">
            Need help with this transaction? Contact support and quote the
            reference above.
          </p>
        </div>
      </DrawerContent>
    </Drawer>
  )
}

function Row({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex items-center justify-between gap-4 px-4 py-2 text-sm">
      <span className="text-gray-600 flex-shrink-0">{label}</span>
      {children}
    </div>
  )
}
