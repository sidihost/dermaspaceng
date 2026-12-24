import { NextRequest, NextResponse } from 'next/server'
import { verifyWebhookSignature, fromKobo } from '@/lib/paystack'
import { 
  getTransactionByReference, 
  updateTransactionStatus,
} from '@/lib/wallet'
import { finalizeWalletFunding } from '@/lib/wallet-funding'
import {
  ensureGiftCardRowForTransaction,
  finalizeGiftCardPaystackPayment,
} from '@/lib/gift-cards'
import { finalizeMembershipPaystackPayment } from '@/lib/membership-activation'
import { finalizePendingTransactionFailureOrCancel } from '@/lib/transaction-failure-notice'
import { confirmBookingPayment, markBookingPaymentFailed, getBookingByReference } from '@/lib/booking'
import { notifyBookingPaymentFailed, notifyUser } from '@/lib/notifications'

// POST /api/webhooks/paystack - Handle Paystack webhooks
export async function POST(request: NextRequest) {
  try {
    const payload = await request.text()
    const signature = request.headers.get('x-paystack-signature') || ''
    
    // Verify webhook signature
    if (!verifyWebhookSignature(payload, signature)) {
      console.error('Invalid Paystack webhook signature')
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
    }
    
    const event = JSON.parse(payload)
    
    console.log('Paystack webhook event:', event.event)
    
    switch (event.event) {
      case 'charge.success':
        await handleChargeSuccess(event.data)
        break
        
      case 'charge.failed':
        await handleChargeFailed(event.data)
        break
        
      case 'transfer.success':
        // Handle transfer success if needed
        break
        
      case 'transfer.failed':
        // Handle transfer failure if needed
        break
        
      default:
        console.info('[paystack-webhook] ignored event:', event.event)
    }
    
    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('Webhook error:', error)
    return NextResponse.json({ error: 'Webhook processing failed' }, { status: 500 })
  }
}

async function handleChargeSuccess(data: {
  reference: string
  amount: number
  currency?: string
  customer: { email: string }
  metadata?: { user_id?: number; type?: string; booking_id?: string; booking_reference?: string }
}) {
  try {
    const currency = String(data.currency || 'NGN').toUpperCase()
    if (currency !== 'NGN') {
      console.error('[paystack-webhook] unexpected currency', currency, 'for reference', data.reference)
      return
    }

    if (data.metadata?.type === 'booking') {
      const result = await confirmBookingPayment({
        paymentReference: data.reference,
        paymentMethod: 'paystack',
        paidKobo: Number(data.amount),
        currency,
      })
      if (!result.bookingId) {
        console.error('[paystack-webhook] booking not found for reference', data.reference)
      } else if (result.confirmed) {
        console.log('[paystack-webhook] confirmed booking', result.bookingId)
      }
      return
    }

    const transaction = await getTransactionByReference(data.reference)
    
    if (!transaction) {
      console.error('Transaction not found for reference:', data.reference)
      // Membership checkout initializes Paystack before inserting its pending row.
      // Retry only this recognizable race; other products may share the account.
      if (data.metadata?.type === 'membership_subscription' && data.reference.startsWith('MS_')) {
        throw new Error('Membership transaction not yet available')
      }
      return
    }
    
    const rawMeta = transaction.metadata as unknown
    let metadata: { type?: string; item_type?: string; channel?: string } = {}
    if (typeof rawMeta === 'string') {
      try {
        metadata = JSON.parse(rawMeta) || {}
      } catch {
        metadata = {}
      }
    } else if (rawMeta && typeof rawMeta === 'object') {
      metadata = rawMeta as { type?: string; item_type?: string; channel?: string }
    }
    const txType = metadata.type || metadata.item_type || data.metadata?.type

    // Skip if already processed — still repair any missing gift card row
    if (transaction.status === 'completed') {
      if (txType === 'gift_card') {
        const repaired = await ensureGiftCardRowForTransaction(transaction, {
          amount: fromKobo(data.amount),
          customerEmail: data.customer?.email,
          paystackReference: data.reference,
        })
        if (!repaired.request) throw new Error('Gift card row repair failed')
      }
      console.log('Transaction already processed:', data.reference)
      return
    }
    
    const amount = fromKobo(data.amount)
    const expectedAmount = Number(transaction.amount)
    if (!Number.isFinite(amount) || !Number.isFinite(expectedAmount) || expectedAmount <= 0 || amount < expectedAmount - 0.01) {
      console.error('[paystack-webhook] underpayment rejected for', data.reference, { amount, expectedAmount })
      await finalizePendingTransactionFailureOrCancel({
        transaction,
        nextStatus: 'failed',
        reason: 'Payment amount did not match expected order total',
        customerEmail: data.customer?.email,
      })
      return
    }

    const userId = transaction.user_id
    
    const channelLabel = metadata.channel === 'bank_transfer' ? 'Bank Transfer' : 'Paystack'

    if (txType === 'wallet_funding' || (!txType && transaction.type === 'credit')) {
      const result = await finalizeWalletFunding({
        userId,
        amount,
        paymentReference: transaction.payment_reference || data.reference,
        paystackReference: data.reference,
        customerEmail: data.customer?.email,
        channelLabel,
      })
      if (!result.credited && !result.alreadyProcessed) {
        throw new Error(result.error || 'Wallet credit failed')
      }
      if (result.alreadyProcessed) {
        console.log('[paystack-webhook] already processed', data.reference)
      }
    } else if (txType === 'gift_card') {
      const gcResult = await finalizeGiftCardPaystackPayment({
        transaction,
        paystackReference: data.reference,
        amount,
        customerEmail: data.customer?.email,
        channelLabel,
      })
      // The finalizer can swallow a gift card row-write failure after claiming
      // the transaction. Repair only the durable row, never replay its emails.
      if (!gcResult.giftCardRequest) {
        const repaired = await ensureGiftCardRowForTransaction(transaction, {
          amount,
          customerEmail: data.customer?.email,
          paystackReference: data.reference,
        })
        if (!repaired.request) throw new Error('Gift card row repair failed')
      }
      if (gcResult.alreadyProcessed) {
        console.log('[paystack-webhook] gift card already processed', data.reference)
      }
    } else if (txType === 'membership_subscription') {
      const msResult = await finalizeMembershipPaystackPayment({
        transaction,
        paystackReference: data.reference,
        amountPaid: amount,
        customerEmail: data.customer?.email,
      })
      if (!msResult.activated && !msResult.alreadyProcessed &&
          msResult.error !== 'plan_not_found' && msResult.error !== 'amount_mismatch') {
        throw new Error(msResult.error || 'Membership activation failed')
      }
      if (msResult.alreadyProcessed) {
        console.log('[paystack-webhook] membership already processed', data.reference)
      }
    } else {
      const updated = await updateTransactionStatus(transaction.id, 'completed')
      if (!updated) throw new Error('Transaction status update failed')
    }
  } catch (error) {
    console.error('Handle charge success error:', error)
    throw error
  }
}

async function handleChargeFailed(data: {
  reference: string
  gateway_response: string
  customer: { email: string }
  metadata?: { type?: string; booking_id?: string; booking_reference?: string }
}) {
  try {
    // Booking failures live in the bookings table, not the wallet
    // transactions table. We still record them — admins want to see
    // why a customer didn't make it through, and the customer
    // themselves should get a "your card was declined, try again"
    // email so they don't think the booking silently disappeared.
    if (data.metadata?.type === 'booking') {
      const reason = data.gateway_response || 'Payment failed at gateway'
      const result = await markBookingPaymentFailed({
        paymentReference: data.reference,
        reason,
        source: 'webhook',
      })
      if (result.updated && result.bookingId) {
        try {
          const booking = data.metadata?.booking_reference
            ? await getBookingByReference(data.metadata.booking_reference)
            : null
          if (booking) {
            await notifyBookingPaymentFailed(booking, reason)
          }
        } catch (err) {
          console.error('[paystack-webhook] notify booking failure', err)
        }
      } else if (!result.bookingId) {
        console.error('[paystack-webhook] booking not found for failed charge', data.reference)
      }
      return
    }

    const transaction = await getTransactionByReference(data.reference)
    
    if (!transaction) {
      console.error('Transaction not found for reference:', data.reference)
      // Membership checkout initializes Paystack before inserting its pending row.
      // Retry only this recognizable race; other products may share the account.
      if (data.metadata?.type === 'membership_subscription' && data.reference.startsWith('MS_')) {
        throw new Error('Membership transaction not yet available')
      }
      return
    }
    
    const { transitioned } = await finalizePendingTransactionFailureOrCancel({
      transaction,
      nextStatus: 'failed',
      reason: data.gateway_response || 'Payment failed',
      customerEmail: data.customer?.email,
    })

    if (!transitioned) {
      return
    }

    // In-app bell entry for the failed payment. Previously only an
    // email went out, so the failure was invisible inside the app —
    // the customer would just see a stuck "pending" row with no
    // explanation. The deep-link opens the transaction's detail page
    // (which surfaces the failure reason + a "fund again" action).
    try {
      const ref = transaction.payment_reference || data.reference
      await notifyUser({
        userId: String(transaction.user_id),
        title: 'Payment failed',
        message: `Your payment of \u20A6${Number(transaction.amount).toLocaleString('en-NG')} couldn't be completed${
          data.gateway_response ? ` (${data.gateway_response})` : ''
        }. Tap to try again.`,
        type: 'status_update',
        referenceType: 'transaction',
        referenceId: ref,
        actionUrl: `/dashboard/transactions/${ref}`,
        priority: 'high',
      })
    } catch (err) {
      console.error('[paystack-webhook] notify wallet failure', err)
    }
  } catch (error) {
    console.error('Handle charge failed error:', error)
    throw error
  }
}
