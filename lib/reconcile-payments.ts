/**
 * lib/reconcile-payments.ts
 *
 * Active reconciliation for pending Paystack wallet fundings, gift cards, and
 * membership subscriptions.
 */

import {
  getPendingFundingTransactions,
  getTransactionByReference,
  expireStalePendingFundings,
  type Transaction,
} from './wallet'
import { finalizeWalletFunding } from './wallet-funding'
import { finalizeGiftCardPaystackPayment } from './gift-cards'
import { finalizeMembershipPaystackPayment } from './membership-activation'
import {
  finalizePendingTransactionFailureOrCancel,
  getPendingFailureNoticeTransactions,
  retryPendingFailureNotice,
} from './transaction-failure-notice'
import { query, isDatabaseConfigured } from './db'
import { classifyPaystackStatusForReconcile } from './payment-reconcile-policy'
import { getPaystackSecretKey, verifyPayment, fromKobo } from './paystack'

export interface ReconcileResult {
  checked: number
  credited: number
  failed: number
  cancelled: number
  stillPending: number
  errors: number
  expired?: number
  noticesRecovered?: number
}

function parseMeta(tx: Transaction): { type?: string; item_type?: string; channel?: string } {
  const raw = tx.metadata as unknown
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? parsed : {}
    } catch {
      return {}
    }
  }
  return raw && typeof raw === 'object'
    ? (raw as { type?: string; item_type?: string; channel?: string })
    : {}
}

function channelFor(tx: Transaction): string | undefined {
  return parseMeta(tx).channel
}

function channelLabelFor(tx: Transaction): string {
  return channelFor(tx) === 'bank_transfer' ? 'Bank Transfer' : 'Paystack'
}

function transactionAgeSeconds(tx: Transaction): number {
  const created = new Date(tx.created_at).getTime()
  if (!Number.isFinite(created)) return 0
  return Math.max(0, Math.floor((Date.now() - created) / 1000))
}

/**
 * Reconcile a single pending funding transaction against Paystack.
 * Returns the outcome bucket so callers can aggregate counts.
 */
export async function reconcileOnePending(
  tx: Transaction,
  opts?: { isDirectCallback?: boolean },
): Promise<'credited' | 'failed' | 'cancelled' | 'pending' | 'error'> {
  const meta = parseMeta(tx)
  const txType =
    meta.type ||
    meta.item_type ||
    ((tx.description || '').toLowerCase().includes('gift card') ? 'gift_card' : undefined)

  const ref =
    tx.paystack_reference ||
    tx.payment_reference ||
    (tx as { reference?: string }).reference
  if (!ref) return 'pending'

  try {
    const verification = await verifyPayment(ref)
    const data = verification?.data
    if (!data) return 'pending'

    const decision = classifyPaystackStatusForReconcile({
      paystackStatus: data.status,
      gatewayResponse: data.gateway_response,
      channel: channelFor(tx),
      ageSeconds: transactionAgeSeconds(tx),
      isDirectCallback: opts?.isDirectCallback,
    })

    if (decision.action === 'credit') {
      const amount = fromKobo(data.amount)
      const expectedAmount = Number(tx.amount)
      const currency = String(data.currency || '').toUpperCase()
      if (
        currency !== 'NGN' ||
        !Number.isFinite(amount) ||
        !Number.isFinite(expectedAmount) ||
        expectedAmount <= 0 ||
        amount < expectedAmount - 0.01
      ) {
        await finalizePendingTransactionFailureOrCancel({
          transaction: tx,
          nextStatus: 'failed',
          reason: 'Payment currency or amount did not match order total',
          customerEmail: data.customer?.email,
        })
        return 'failed'
      }

      if (txType === 'membership_subscription') {
        const msResult = await finalizeMembershipPaystackPayment({
          transaction: tx,
          paystackReference: data.reference,
          amountPaid: amount,
          customerEmail: data.customer?.email,
        })
        return msResult.activated || msResult.alreadyProcessed
          ? 'credited'
          : 'error'
      }

      if (txType === 'gift_card') {
        const gcResult = await finalizeGiftCardPaystackPayment({
          transaction: tx,
          paystackReference: data.reference,
          amount,
          customerEmail: data.customer?.email,
          channelLabel: channelLabelFor(tx),
        })
        return gcResult.finalized || gcResult.alreadyProcessed
          ? 'credited'
          : 'error'
      }

      const result = await finalizeWalletFunding({
        userId: tx.user_id,
        amount,
        paymentReference:
          tx.payment_reference ||
          (tx as { reference?: string }).reference ||
          data.reference,
        paystackReference: data.reference,
        customerEmail: data.customer?.email,
        channelLabel: channelLabelFor(tx),
      })
      return result.credited || result.alreadyProcessed ? 'credited' : 'error'
    }

    if (decision.action === 'fail') {
      await finalizePendingTransactionFailureOrCancel({
        transaction: tx,
        nextStatus: 'failed',
        reason: decision.reason,
        customerEmail: data.customer?.email,
      })
      return 'failed'
    }

    if (decision.action === 'cancel') {
      await finalizePendingTransactionFailureOrCancel({
        transaction: tx,
        nextStatus: 'cancelled',
        reason: decision.reason,
        customerEmail: data.customer?.email,
      })
      return 'cancelled'
    }

    return 'pending'
  } catch (error) {
    console.error('[reconcile-payments] verify failed for', ref, error)
    return 'error'
  }
}

/**
 * Recover any failed/cancelled transactions whose initial SMTP notification
 * did not deliver so no first cancellation email stays lost.
 */
async function recoverUnsentFailureNotices(
  userId?: string | number,
): Promise<number> {
  try {
    const unsent = await getPendingFailureNoticeTransactions({ userId, limit: 50 })
    let recovered = 0
    for (const tx of unsent) {
      const sent = await retryPendingFailureNotice(tx)
      if (sent) recovered++
    }
    return recovered
  } catch (err) {
    console.error('[reconcile-payments] recoverUnsentFailureNotices error:', err)
    return 0
  }
}

/**
 * Reconcile every stale pending Paystack funding across all users.
 * Used by the QStash cron sweep.
 */
export async function reconcilePendingFundings(opts?: {
  minAgeSeconds?: number
  maxAgeHours?: number
  limit?: number
  expireOlderThanHours?: number
}): Promise<ReconcileResult> {
  const pending = await getPendingFundingTransactions(
    opts?.minAgeSeconds ?? 60,
    opts?.maxAgeHours ?? 24 * 30,
    opts?.limit ?? 100,
  )

  const result: ReconcileResult = {
    checked: pending.length,
    credited: 0,
    failed: 0,
    cancelled: 0,
    stillPending: 0,
    errors: 0,
    expired: 0,
    noticesRecovered: 0,
  }

  for (const tx of pending) {
    const outcome = await reconcileOnePending(tx)
    if (outcome === 'credited') result.credited++
    else if (outcome === 'failed') result.failed++
    else if (outcome === 'cancelled') result.cancelled++
    else if (outcome === 'pending') result.stillPending++
    else result.errors++
  }

  result.expired = await expireStalePendingFundings(
    opts?.expireOlderThanHours ?? 24,
  )
  result.noticesRecovered = await recoverUnsentFailureNotices()

  return result
}

/**
 * Reconcile pending fundings belonging to a single user.
 */
export async function reconcileUserPendingFundings(
  references: string[],
  userId?: string | number,
): Promise<ReconcileResult> {
  const result: ReconcileResult = {
    checked: 0,
    credited: 0,
    failed: 0,
    cancelled: 0,
    stillPending: 0,
    errors: 0,
    noticesRecovered: 0,
  }

  for (const ref of references) {
    const tx = await getTransactionByReference(ref)
    if (!tx) continue
    if (tx.status === 'cancelled' || tx.status === 'failed') {
      const recovered = await retryPendingFailureNotice(tx)
      if (recovered) result.noticesRecovered = (result.noticesRecovered ?? 0) + 1
      continue
    }
    if (tx.status !== 'pending') continue
    result.checked++
    const outcome = await reconcileOnePending(tx)
    if (outcome === 'credited') result.credited++
    else if (outcome === 'failed') result.failed++
    else if (outcome === 'cancelled') result.cancelled++
    else if (outcome === 'pending') result.stillPending++
    else result.errors++
  }

  if (userId !== undefined && userId !== null) {
    result.noticesRecovered =
      (result.noticesRecovered ?? 0) +
      (await recoverUnsentFailureNotices(userId))
  }

  return result
}

/**
 * Immediately reconcile a single reference owned by `userId` (no age delay),
 * used when returning to or polling `/dashboard/wallet/payment-status`.
 */
export async function reconcileUserReference(
  userId: string | number,
  reference: string,
): Promise<ReconcileResult> {
  const result: ReconcileResult = {
    checked: 0,
    credited: 0,
    failed: 0,
    cancelled: 0,
    stillPending: 0,
    errors: 0,
    noticesRecovered: 0,
  }

  const tx = await getTransactionByReference(reference)
  if (!tx || String(tx.user_id) !== String(userId)) {
    return result
  }

  if (tx.status === 'cancelled' || tx.status === 'failed') {
    const recovered = await retryPendingFailureNotice(tx)
    if (recovered) result.noticesRecovered = 1
    return result
  }

  if (tx.status !== 'pending') {
    return result
  }

  result.checked = 1
  const outcome = await reconcileOnePending(tx, { isDirectCallback: true })
  if (outcome === 'credited') result.credited++
  else if (outcome === 'failed') result.failed++
  else if (outcome === 'cancelled') result.cancelled++
  else if (outcome === 'pending') result.stillPending++
  else result.errors++

  return result
}

/**
 * Quickly verifies any recent pending Paystack/bank-transfer gift card
 * transactions so paid gift cards appear in customer history and admin
 * queues even if the browser closed before callback or a webhook was missed.
 */
export async function reconcilePendingGiftCardTransactions(opts: {
  userId?: string | number
  limit?: number
} = {}): Promise<number> {
  if (!isDatabaseConfigured() || !getPaystackSecretKey()) return 0

  const limit = Math.max(1, Math.min(20, opts.limit ?? 5))
  const hasUserFilter =
    opts.userId !== undefined &&
    opts.userId !== null &&
    String(opts.userId).trim() !== ''

  try {
    const sqlText = hasUserFilter
      ? `SELECT *, reference AS payment_reference
           FROM transactions
          WHERE status = 'pending'
            AND payment_method IN ('paystack', 'bank_transfer')
            AND user_id::text = $1::text
            AND created_at <= NOW() - INTERVAL '15 seconds'
            AND created_at >= NOW() - INTERVAL '14 days'
            AND (
              COALESCE(metadata->>'type', '') = 'gift_card'
              OR COALESCE(metadata->>'item_type', '') = 'gift_card'
              OR LOWER(COALESCE(description, '')) LIKE '%gift card%'
            )
          ORDER BY created_at DESC
          LIMIT $2`
      : `SELECT *, reference AS payment_reference
           FROM transactions
          WHERE status = 'pending'
            AND payment_method IN ('paystack', 'bank_transfer')
            AND created_at <= NOW() - INTERVAL '15 seconds'
            AND created_at >= NOW() - INTERVAL '14 days'
            AND (
              COALESCE(metadata->>'type', '') = 'gift_card'
              OR COALESCE(metadata->>'item_type', '') = 'gift_card'
              OR LOWER(COALESCE(description, '')) LIKE '%gift card%'
            )
          ORDER BY created_at DESC
          LIMIT $1`

    const res = await query<Transaction>(
      sqlText,
      hasUserFilter ? [String(opts.userId), limit] : [limit],
    )

    let settled = 0
    for (const tx of res.rows) {
      const outcome = await reconcileOnePending(tx, { isDirectCallback: false })
      if (outcome === 'credited') settled++
    }
    return settled
  } catch (err) {
    console.warn('[reconcilePendingGiftCardTransactions] skipped:', err)
    return 0
  }
}
