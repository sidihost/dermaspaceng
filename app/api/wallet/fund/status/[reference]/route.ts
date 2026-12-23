/**
 * /api/wallet/fund/status/[reference]
 *
 * Lightweight poll endpoint for the bank-transfer verification
 * screen. The page hits this every ~5s and watches for one of:
 *
 *   { status: 'pending' }                  → keep polling
 *   { status: 'completed', amount: N }     → redirect to wallet
 *   { status: 'failed'   , reason: 'msg' } → show error tile
 *
 * We deliberately do NOT trigger Paystack's verify here. The
 * existing webhook (/api/webhooks/paystack) is the source of
 * truth — when Paystack confirms the transfer it flips our
 * transaction row to `completed`. This endpoint just reflects the
 * row's current state. That keeps the polling cheap (single DB
 * lookup) and prevents us from double-crediting if a customer
 * mashes refresh.
 *
 * Auth: must be the same user who created the transaction. We
 * compare `transaction.user_id` to the session user.
 */

import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { getTransactionByReference } from '@/lib/wallet'
import { finalizeWalletFunding } from '@/lib/wallet-funding'
import {
  ensureGiftCardRowForTransaction,
  finalizeGiftCardPaystackPayment,
} from '@/lib/gift-cards'
import { verifyPayment, fromKobo } from '@/lib/paystack'

type Status = 'pending' | 'completed' | 'failed' | 'expired'

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ reference: string }> },
) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { reference } = await context.params
    if (!reference) {
      return NextResponse.json({ error: 'Missing reference' }, { status: 400 })
    }

    const tx = await getTransactionByReference(reference)
    if (!tx) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 })
    }
    if (String(tx.user_id) !== String(user.id)) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 })
    }

    let status: Status = 'pending'
    let reason: string | null = null

    const rawMeta = tx.metadata as unknown
    let meta: { type?: string; item_type?: string; channel?: string } = {}
    if (typeof rawMeta === 'string') {
      try {
        meta = JSON.parse(rawMeta) || {}
      } catch {
        meta = {}
      }
    } else if (rawMeta && typeof rawMeta === 'object') {
      meta = rawMeta as { type?: string; item_type?: string; channel?: string }
    }
    const txType =
      meta.type ||
      meta.item_type ||
      ((tx.description || '').toLowerCase().includes('gift card') ? 'gift_card' : undefined)

    if (tx.status === 'completed') {
      if (txType === 'gift_card') {
        await ensureGiftCardRowForTransaction(tx).catch((err) => {
          console.error('[wallet/fund/status] gift card repair failed:', err)
        })
      }
      status = 'completed'
    } else if (tx.status === 'failed') {
      status = 'failed'
      reason = tx.error_message
    } else if (tx.status === 'cancelled') {
      status = 'expired'
    } else {
      try {
        const v = await verifyPayment(reference)
        if (v?.data?.status === 'success') {
          const amount = fromKobo(v.data.amount)
          const expectedAmount = Number(tx.amount)
          const currency = String(v.data.currency || '').toUpperCase()
          if (
            currency !== 'NGN' ||
            !Number.isFinite(amount) ||
            !Number.isFinite(expectedAmount) ||
            expectedAmount <= 0 ||
            amount < expectedAmount - 0.01
          ) {
            const { finalizePendingTransactionFailureOrCancel } = await import(
              '@/lib/transaction-failure-notice'
            )
            reason = 'Payment currency or amount did not match order total'
            await finalizePendingTransactionFailureOrCancel({
              transaction: tx,
              nextStatus: 'failed',
              reason,
              customerEmail: v.data.customer?.email,
            })
            status = 'failed'
          } else {
            const channelLabel =
              meta.channel === 'bank_transfer'
                ? 'Bank Transfer'
                : 'Paystack'

            if (txType === 'gift_card') {
              const gcResult = await finalizeGiftCardPaystackPayment({
                transaction: tx,
                paystackReference: v.data.reference,
                amount,
                customerEmail: v.data.customer?.email,
                channelLabel,
              })
              status =
                gcResult.finalized || gcResult.alreadyProcessed
                  ? 'completed'
                  : 'pending'
            } else if (txType !== 'membership_subscription') {
              const result = await finalizeWalletFunding({
                userId: tx.user_id,
                amount,
                paymentReference: reference,
                paystackReference: v.data.reference,
                customerEmail: v.data.customer?.email,
                channelLabel,
              })
              status =
                result.credited || result.alreadyProcessed ? 'completed' : 'pending'
            }
          }
        } else if (v?.data?.status === 'failed' || v?.data?.status === 'abandoned') {
          const isAbandoned = v.data.status === 'abandoned'
          const { finalizePendingTransactionFailureOrCancel } = await import(
            '@/lib/transaction-failure-notice'
          )
          reason = isAbandoned
            ? 'Payment cancelled before completion'
            : v.data.gateway_response || 'Payment failed'
          await finalizePendingTransactionFailureOrCancel({
            transaction: tx,
            nextStatus: isAbandoned ? 'cancelled' : 'failed',
            reason,
            customerEmail: v.data.customer?.email,
          })
          status = isAbandoned ? 'expired' : 'failed'
        }
      } catch {
        // Network blip — stay pending and let the next poll try again.
      }
    }

    // Re-read so a fresh credit surfaces the up-to-date amount/status.
    const finalTx =
      status === 'completed' ? await getTransactionByReference(reference) : tx

    return NextResponse.json({
      status,
      reason,
      amount: finalTx?.amount ?? tx.amount,
      paid_at:
        status === 'completed' ? finalTx?.updated_at ?? tx.updated_at : null,
    })
  } catch (error) {
    console.error('Wallet fund status poll error:', error)
    return NextResponse.json(
      { error: 'Status check failed' },
      { status: 500 },
    )
  }
}

// Exposes the amount in NGN (not kobo) so the UI doesn't need to
// know about the conversion. Used by the success screen.
export const dynamic = 'force-dynamic'
