import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import {
  generateReference,
  getPaystackSecretKey,
  initializePayment,
  toKobo,
} from '@/lib/paystack'
import { getBaseUrl } from '@/lib/app-url'
import { createPendingTransaction, type Transaction } from '@/lib/wallet'
import { recoverWalletPayment } from '@/lib/wallet-recovery'
import { checkWalletPaymentBudget, completeWalletPayment } from '@/lib/wallet-payment-effects'
import { ensureGiftCardRowForTransaction, recordWalletPaidGiftCard } from '@/lib/gift-cards'

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store, max-age=0' }

function giftCardPendingResponse(transactionId: Transaction['id']) {
  return NextResponse.json(
    {
      success: false,
      paid: true,
      fulfillmentPending: true,
      transactionId,
      message: 'Payment was taken, but your gift card still needs to be saved. Do not pay again. Check your payment history or contact support with your transaction ID.',
    },
    { status: 202, headers: NO_STORE_HEADERS },
  )
}

async function repairGiftCard(transaction: Transaction, email: string): Promise<boolean> {
  try {
    const repaired = await ensureGiftCardRowForTransaction(transaction, { customerEmail: email })
    return Boolean(repaired.request)
  } catch (error) {
    console.error('[payment/recover] gift card repair failed:', error)
    return false
  }
}

// POST: Resume/recover abandoned payment
export async function recoverPayment(
  request: NextRequest,
  recoveryBody?: { token: unknown; paymentMethod: 'wallet' },
) {
  try {
    const body = (recoveryBody ?? await request.json().catch(() => ({}))) as {
      token?: unknown
      paymentMethod?: string
    }
    const token = typeof body.token === 'string' ? body.token.trim() : ''
    const paymentMethod = body.paymentMethod

    if (!token) {
      return NextResponse.json(
        { error: 'Recovery token required' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    // Fetch the abandoned payment
    const abandonedPayments = await sql`
      SELECT ap.*, u.email, u.first_name, u.last_name
      FROM abandoned_payments ap
      JOIN users u ON ap.user_id = u.id
      WHERE ap.recovery_token = ${token}
        AND (
          (ap.recovered = false AND ap.expires_at > NOW())
          OR (${paymentMethod === 'wallet'} AND ap.recovered = true)
        )
    `

    if (abandonedPayments.length === 0) {
      return NextResponse.json(
        { error: 'Recovery link expired or invalid' },
        { status: 404, headers: NO_STORE_HEADERS },
      )
    }

    const payment = abandonedPayments[0]
    const itemDetails =
      payment.item_details && typeof payment.item_details === 'object'
        ? (payment.item_details as Record<string, unknown>)
        : {}
    const paymentType = String(payment.payment_type || 'service')
    const numericAmount = Number(payment.amount)

    if (!Number.isFinite(numericAmount) || numericAmount < 100) {
      return NextResponse.json(
        { error: 'Invalid payment amount' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    // Check if user is logged in and matches
    const currentUser = await getCurrentUser()
    if (paymentMethod === 'wallet') {
      if (!currentUser) {
        return NextResponse.json(
          { error: 'Please sign in to pay with your wallet.' },
          { status: 401, headers: NO_STORE_HEADERS },
        )
      }
      if (String(currentUser.id) !== String(payment.user_id)) {
        return NextResponse.json(
          { error: 'This recovery link belongs to a different account' },
          { status: 403, headers: NO_STORE_HEADERS },
        )
      }
    } else if (currentUser && String(currentUser.id) !== String(payment.user_id)) {
      return NextResponse.json(
        { error: 'This recovery link belongs to a different account' },
        { status: 403, headers: NO_STORE_HEADERS },
      )
    }

    const baseUrl = getBaseUrl(request)

    // Handle payment based on method
    if (paymentMethod === 'wallet') {
      if (paymentType === 'wallet_funding') {
        return NextResponse.json(
          { error: 'Wallet top-ups must be paid through Paystack, not your wallet.' },
          { status: 400, headers: NO_STORE_HEADERS },
        )
      }

      // A committed recovery can be inspected/repaired after a lost response or
      // process crash. Never charge again, even if fulfillment is unavailable.
      if (payment.recovered) {
        const transactions = payment.transaction_id ? await sql`
          SELECT *, reference AS payment_reference FROM transactions
          WHERE id = ${payment.transaction_id} AND user_id = ${payment.user_id}
            AND payment_method = 'wallet' AND status = 'completed'
        ` : []
        const transaction = transactions[0] as Transaction | undefined
        if (transaction && paymentType === 'gift_card' &&
            !(await repairGiftCard(transaction, String(payment.email)))) {
          return giftCardPendingResponse(transaction.id)
        }
        return NextResponse.json(
          {
            success: false,
            ...(transaction ? { paid: true, transactionId: transaction.id } : {}),
            message: transaction
              ? 'This recovery has already been paid. No new payment was taken. Do not pay again.'
              : 'This recovery link has already been used. No new payment was taken. Check your transaction history or contact support before making another payment.',
          },
          { status: 409, headers: NO_STORE_HEADERS },
        )
      }

      // If user wants to pay with wallet, check balance
      const wallets = await sql`
        SELECT balance FROM wallets WHERE user_id = ${payment.user_id}
      `

      if (wallets.length === 0 || Number(wallets[0].balance) < numericAmount) {
        return NextResponse.json(
          {
            error: 'Insufficient wallet balance. No new payment was taken by this request. Check your transaction history if you just paid.',
            balance: Number(wallets[0]?.balance || 0),
            required: numericAmount,
          },
          { status: 400, headers: NO_STORE_HEADERS },
        )
      }

      const budget = await checkWalletPaymentBudget(payment.user_id, numericAmount)
      if (budget.error) {
        return NextResponse.json(budget.error, { status: 400, headers: NO_STORE_HEADERS })
      }

      let transaction: Transaction | null
      try {
        transaction = await recoverWalletPayment(token, payment.user_id)
      } catch (error) {
        console.error('[payment/recover] wallet recovery could not be confirmed:', error)
        return NextResponse.json(
          { error: 'We could not confirm your payment. Reopen this link to check its status or check your transaction history before making another payment.' },
          { status: 503, headers: NO_STORE_HEADERS },
        )
      }
      if (transaction) {
        const invoice = await completeWalletPayment({
          user: {
            id: payment.user_id,
            email: String(payment.email),
            first_name: String(payment.first_name || ''),
            last_name: String(payment.last_name || ''),
          },
          transaction,
          amount: numericAmount,
          description: typeof itemDetails.description === 'string' ? itemDetails.description : undefined,
          itemType: paymentType,
          itemDetails,
          newBalance: Math.max(0, Number(wallets[0].balance) - numericAmount),
          budgetAlert: budget.alert,
          logPrefix: 'payment/recover',
        })
        if (paymentType === 'gift_card') {
          try {
            const fullSenderName =
              String(itemDetails.senderName || '').trim() ||
              `${payment.first_name || ''} ${payment.last_name || ''}`.trim() ||
              'Customer'
            const saved = await recordWalletPaidGiftCard({
              user: {
                id: String(payment.user_id),
                email: String(payment.email),
                first_name: payment.first_name ? String(payment.first_name) : undefined,
                last_name: payment.last_name ? String(payment.last_name) : undefined,
              },
              transaction,
              invoiceNumber: invoice?.invoice_number ?? null,
              itemDetails: {
                amount: numericAmount,
                design: itemDetails.design ? String(itemDetails.design) : undefined,
                designName: itemDetails.designName ? String(itemDetails.designName) : undefined,
                designGradient: itemDetails.designGradient
                  ? String(itemDetails.designGradient)
                  : undefined,
                occasion: itemDetails.occasion ? String(itemDetails.occasion) : undefined,
                font: itemDetails.font ? String(itemDetails.font) : undefined,
                fontName: itemDetails.fontName ? String(itemDetails.fontName) : undefined,
                recipientName:
                  String(itemDetails.recipientName || '').trim() || 'Recipient',
                recipientEmail: itemDetails.recipientEmail
                  ? String(itemDetails.recipientEmail)
                  : undefined,
                recipientPhone: itemDetails.recipientPhone
                  ? String(itemDetails.recipientPhone)
                  : undefined,
                senderName: fullSenderName,
                senderEmail: String(payment.email),
                personalMessage: itemDetails.personalMessage
                  ? String(itemDetails.personalMessage)
                  : undefined,
                deliveryMethod: itemDetails.deliveryMethod
                  ? String(itemDetails.deliveryMethod)
                  : 'email',
                deliveryDate: itemDetails.deliveryDate
                  ? String(itemDetails.deliveryDate)
                  : null,
              },
            })
            if (!saved.request && !(await repairGiftCard(transaction, String(payment.email)))) {
              return giftCardPendingResponse(transaction.id)
            }
          } catch (gcError) {
            console.error('[payment/recover] gift card persistence failed:', gcError)
            if (!(await repairGiftCard(transaction, String(payment.email)))) {
              return giftCardPendingResponse(transaction.id)
            }
          }
        }

        return NextResponse.json(
          {
            success: true,
            message: 'Payment completed successfully',
            paid: true,
            transactionId: transaction.id,
          },
          { headers: NO_STORE_HEADERS },
        )
      }

      return NextResponse.json(
        {
          success: false,
          message: 'No new payment was taken by this request. The recovery link is already used, expired, or your wallet balance has changed. Reopen the link to check its status before making another payment.',
        },
        { status: 409, headers: NO_STORE_HEADERS },
      )
    }

    // Initialize Paystack payment
    if (!getPaystackSecretKey()) {
      return NextResponse.json(
        { error: 'Payment gateway is not configured.' },
        { status: 503, headers: NO_STORE_HEADERS },
      )
    }

    const reference = generateReference('RCV')
    const txType = paymentType === 'gift_card' ? 'debit' : 'credit'
    const description =
      (typeof itemDetails.description === 'string' && itemDetails.description.trim()) ||
      `Recovered ${paymentType} payment`

    const pendingTx = await createPendingTransaction(
      payment.user_id,
      numericAmount,
      txType,
      'paystack',
      description,
      reference,
      reference,
      {
        ...itemDetails,
        type: paymentType,
        recovery_token: token,
      },
    )

    if (!pendingTx) {
      return NextResponse.json(
        { error: 'Failed to prepare recovery transaction' },
        { status: 500, headers: NO_STORE_HEADERS },
      )
    }

    const paystackResult = await initializePayment({
      email: payment.email,
      amount: toKobo(numericAmount),
      reference,
      callbackUrl: `${baseUrl}/api/wallet/verify?reference=${encodeURIComponent(reference)}`,
      metadata: {
        user_id: payment.user_id,
        type: paymentType,
        recovery_token: token,
        transaction_id: pendingTx.id,
        ...itemDetails,
      },
    })

    if (paystackResult && paystackResult.status && paystackResult.data?.authorization_url) {
      await sql`
        UPDATE abandoned_payments
        SET reminder_count = reminder_count + 1
        WHERE id = ${payment.id}
      `

      return NextResponse.json(
        {
          success: true,
          authorization_url: paystackResult.data.authorization_url,
          reference,
        },
        { headers: NO_STORE_HEADERS },
      )
    }

    return NextResponse.json(
      { error: 'Failed to initialize payment' },
      { status: 500, headers: NO_STORE_HEADERS },
    )
  } catch (error) {
    console.error('Recovery payment error:', error)
    return NextResponse.json(
      { error: 'Failed to process recovery' },
      { status: 500, headers: NO_STORE_HEADERS },
    )
  }
}
