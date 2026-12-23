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
import { createPendingTransaction } from '@/lib/wallet'
import { recordWalletPaidGiftCard } from '@/lib/gift-cards'

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store, max-age=0' }

// GET: Fetch abandoned payment by recovery token
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const token = searchParams.get('token')?.trim()

    if (!token) {
      return NextResponse.json(
        { error: 'Recovery token required' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    const abandonedPayments = await sql`
      SELECT ap.*, u.first_name
      FROM abandoned_payments ap
      JOIN users u ON ap.user_id = u.id
      WHERE ap.recovery_token = ${token}
        AND ap.recovered = false
        AND ap.expires_at > NOW()
    `

    if (abandonedPayments.length === 0) {
      return NextResponse.json(
        { error: 'Recovery link expired or invalid' },
        { status: 404, headers: NO_STORE_HEADERS },
      )
    }

    const payment = abandonedPayments[0]
    const currentUser = await getCurrentUser()
    if (currentUser && String(currentUser.id) !== String(payment.user_id)) {
      return NextResponse.json(
        { error: 'This recovery link belongs to a different account' },
        { status: 403, headers: NO_STORE_HEADERS },
      )
    }

    return NextResponse.json(
      {
        id: payment.id,
        itemType: payment.payment_type,
        amount: Number(payment.amount),
        currency: payment.currency || 'NGN',
        itemDetails: payment.item_details,
        ...(currentUser && String(currentUser.id) === String(payment.user_id)
          ? { user: { firstName: payment.first_name } }
          : {}),
        expiresAt: payment.expires_at,
      },
      { headers: NO_STORE_HEADERS },
    )
  } catch (error) {
    console.error('Recovery fetch error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch recovery data' },
      { status: 500, headers: NO_STORE_HEADERS },
    )
  }
}

// POST: Resume/recover abandoned payment
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      token?: string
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
        AND ap.recovered = false
        AND ap.expires_at > NOW()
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
      // If user wants to pay with wallet, check balance
      const wallets = await sql`
        SELECT balance FROM wallets WHERE user_id = ${payment.user_id}
      `

      if (wallets.length === 0 || Number(wallets[0].balance) < numericAmount) {
        return NextResponse.json(
          {
            error: 'Insufficient wallet balance',
            balance: Number(wallets[0]?.balance || 0),
            required: numericAmount,
          },
          { status: 400, headers: NO_STORE_HEADERS },
        )
      }

      // Process wallet payment
      const { processWalletPayment } = await import('@/lib/wallet')
      const result = await processWalletPayment(
        payment.user_id,
        numericAmount,
        paymentType,
        itemDetails,
      )

      if (result.success && result.transaction) {
        await sql`
          UPDATE abandoned_payments
          SET recovered = true
          WHERE id = ${payment.id}
        `

        if (paymentType === 'gift_card') {
          try {
            const fullSenderName =
              String(itemDetails.senderName || '').trim() ||
              `${payment.first_name || ''} ${payment.last_name || ''}`.trim() ||
              'Customer'
            await recordWalletPaidGiftCard({
              user: {
                id: String(payment.user_id),
                email: String(payment.email),
                first_name: payment.first_name ? String(payment.first_name) : undefined,
                last_name: payment.last_name ? String(payment.last_name) : undefined,
              },
              transaction: result.transaction,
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
          } catch (gcError) {
            console.error('[payment/recover] gift card persistence failed:', gcError)
          }
        }

        return NextResponse.json(
          {
            success: true,
            message: 'Payment completed successfully',
            transactionId: result.transactionId,
          },
          { headers: NO_STORE_HEADERS },
        )
      }

      return NextResponse.json(
        { error: result.error || 'Payment failed' },
        { status: 400, headers: NO_STORE_HEADERS },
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
