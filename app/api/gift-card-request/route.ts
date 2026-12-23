import { NextResponse } from 'next/server'
import { sendGiftCardRequestToAdmin, sendGiftCardConfirmation } from '@/lib/email'
import { getCurrentUser } from '@/lib/auth'
import { query } from '@/lib/db'
import { getTransactionByReference } from '@/lib/wallet'
import {
  recordWalletPaidGiftCard,
  upsertGiftCardRequest,
} from '@/lib/gift-cards'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
}

export async function POST(request: Request) {
  try {
    const currentUser = await getCurrentUser()
    if (!currentUser) {
      return NextResponse.json(
        { error: 'Not authenticated' },
        { status: 401, headers: NO_STORE_HEADERS },
      )
    }

    const user = {
      user_id: currentUser.id,
      user_email: currentUser.email,
      first_name: currentUser.first_name,
      last_name: currentUser.last_name,
    }
    const data = await request.json()

    const {
      amount,
      design,
      designName,
      designGradient,
      occasion,
      font,
      fontName,
      recipientName,
      recipientEmail,
      recipientPhone,
      senderName,
      personalMessage,
      deliveryMethod,
      deliveryDate,
      isPaid,
      transactionReference,
    } = data

    const cleanRecipientName = String(recipientName || '').trim()
    const cleanRecipientEmail = String(recipientEmail || '').trim()
    const cleanDeliveryMethod = String(deliveryMethod || 'email').trim().toLowerCase()
    const numericAmount = Number(amount)

    if (
      !Number.isFinite(numericAmount) ||
      !Number.isInteger(numericAmount) ||
      numericAmount < 100 ||
      numericAmount > 10_000_000 ||
      !cleanRecipientName
    ) {
      return NextResponse.json(
        { error: 'A whole-naira gift card amount (min ₦100) and recipient name are required' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    if (cleanDeliveryMethod !== 'download' && (!cleanRecipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanRecipientEmail))) {
      return NextResponse.json(
        { error: 'A valid recipient email address is required for email delivery' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    const fullSenderName =
      String(senderName || '').trim() ||
      `${user.first_name || ''} ${user.last_name || ''}`.trim() ||
      'Customer'

    if (isPaid || transactionReference) {
      if (!transactionReference || typeof transactionReference !== 'string') {
        return NextResponse.json(
          { error: 'A verified payment reference is required' },
          { status: 400, headers: NO_STORE_HEADERS },
        )
      }

      const tx = await getTransactionByReference(transactionReference.trim())
      if (!tx || String(tx.user_id) !== String(user.user_id)) {
        return NextResponse.json(
          { error: 'Payment transaction not found' },
          { status: 404, headers: NO_STORE_HEADERS },
        )
      }

      if (tx.status !== 'completed') {
        return NextResponse.json(
          { error: 'Payment has not completed yet' },
          { status: 400, headers: NO_STORE_HEADERS },
        )
      }

      // Prevent cross-feature replay (e.g., replaying wallet_funding credit or booking tx)
      const rawMeta = tx.metadata as unknown
      let metaObj: Record<string, unknown> = {}
      if (typeof rawMeta === 'string') {
        try {
          metaObj = (JSON.parse(rawMeta) as Record<string, unknown>) || {}
        } catch {
          metaObj = {}
        }
      } else if (rawMeta && typeof rawMeta === 'object') {
        metaObj = rawMeta as Record<string, unknown>
      }
      const metaType = String(metaObj.type || metaObj.item_type || '').toLowerCase()
      const descLower = String(tx.description || '').toLowerCase()
      const isGiftCardTx =
        tx.type === 'debit' &&
        (metaType === 'gift_card' || descLower.includes('gift card'))

      if (!isGiftCardTx) {
        return NextResponse.json(
          { error: 'This payment reference is not a gift card purchase' },
          { status: 400, headers: NO_STORE_HEADERS },
        )
      }

      if (Number(tx.amount) < numericAmount) {
        return NextResponse.json(
          { error: 'Payment amount does not match gift card value' },
          { status: 400, headers: NO_STORE_HEADERS },
        )
      }

      const txRef = tx.payment_reference || (tx as { reference?: string }).reference || transactionReference.trim()
      const existingOrder = await query<{ id: string | number; user_id: string | null }>(
        `SELECT id, user_id FROM gift_card_requests WHERE payment_reference = $1 LIMIT 1`,
        [txRef],
      ).catch(() => ({ rows: [] as Array<{ id: string | number; user_id: string | null }> }))

      if (existingOrder.rows[0] && String(existingOrder.rows[0].user_id) !== String(user.user_id)) {
        return NextResponse.json(
          { error: 'This payment reference is already bound to another order' },
          { status: 409, headers: NO_STORE_HEADERS },
        )
      }

      let invoiceNumber: string | null = null
      try {
        const invRes = await query<{ invoice_number: string }>(
          `SELECT invoice_number FROM invoices WHERE transaction_id = $1 LIMIT 1`,
          [tx.id],
        )
        invoiceNumber = invRes.rows[0]?.invoice_number ?? null
      } catch {
        // non-blocking
      }

      const { request: saved } = await recordWalletPaidGiftCard({
        user: {
          id: String(user.user_id),
          email: user.user_email,
          first_name: user.first_name,
          last_name: user.last_name,
        },
        transaction: tx,
        itemDetails: {
          amount: Math.round(Number(tx.amount)),
          design,
          designName,
          designGradient,
          occasion,
          font,
          fontName,
          recipientName: cleanRecipientName,
          recipientEmail: cleanRecipientEmail || undefined,
          recipientPhone,
          senderName: fullSenderName,
          senderEmail: user.user_email,
          personalMessage,
          deliveryMethod: cleanDeliveryMethod,
          deliveryDate,
        },
        invoiceNumber,
      })

      return NextResponse.json(
        {
          success: true,
          message: 'Gift card order confirmed',
          request: saved,
          transactionReference,
          invoiceNumber,
        },
        { headers: NO_STORE_HEADERS },
      )
    }

    // Unpaid manual request fallback
    const { request: saved } = await upsertGiftCardRequest({
      userId: String(user.user_id),
      details: {
        amount: numericAmount,
        design,
        designName,
        designGradient,
        occasion,
        font,
        fontName,
        recipientName: cleanRecipientName,
        recipientEmail: cleanRecipientEmail || undefined,
        recipientPhone,
        senderName: fullSenderName,
        senderEmail: user.user_email,
        personalMessage,
        deliveryMethod: cleanDeliveryMethod,
        deliveryDate,
      },
      status: 'pending',
      paymentStatus: 'unpaid',
    })

    try {
      await sendGiftCardRequestToAdmin({
        amount: numericAmount,
        design,
        designName,
        designGradient,
        occasion,
        font,
        fontName,
        recipientName,
        recipientEmail,
        recipientPhone,
        senderName: fullSenderName,
        senderEmail: user.user_email,
        personalMessage,
        deliveryMethod,
        deliveryDate,
      })

      await sendGiftCardConfirmation({
        userEmail: user.user_email,
        userName: `${user.first_name || ''} ${user.last_name || ''}`.trim() || 'Valued Customer',
        amount: numericAmount,
        recipientName,
        occasion,
        designName,
        designId: design,
        senderName: fullSenderName,
        fontName: fontName || font,
      })
    } catch (emailErr) {
      console.error('Gift card confirmation email error:', emailErr)
    }

    return NextResponse.json({
      success: true,
      message: 'Gift card request submitted successfully',
      request: saved,
    })
  } catch (error) {
    console.error('Gift card request error:', error)
    return NextResponse.json(
      { error: 'Failed to submit request' },
      { status: 500 }
    )
  }
}
