import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser, getUserById } from '@/lib/auth'
import { getTransactionByReference, formatCurrency } from '@/lib/wallet'
import { query } from '@/lib/db'
import {
  ensureGiftCardRowForTransaction,
  ensureGiftCardSchema,
} from '@/lib/gift-cards'
import { canAccessReceipt, isTeamMember } from '@/lib/receipt-access'

export const dynamic = 'force-dynamic'

// GET /api/wallet/transactions/[reference]
// Returns a single transaction (by our reference OR Paystack's),
// accessible to the transaction owner as well as staff/admin for
// receipt verification and client support.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ reference: string }> },
) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { reference } = await params
    if (!reference) {
      return NextResponse.json({ error: 'Missing reference' }, { status: 400 })
    }

    const tx = await getTransactionByReference(reference)

    // Never leak another user's transaction to unrelated customers.
    if (!tx || !canAccessReceipt(user, tx.user_id)) {
      return NextResponse.json({ error: 'Transaction not found' }, { status: 404 })
    }

    const viewerIsTeam = isTeamMember(user.role) && String(tx.user_id) !== String(user.id)
    let customer: { id: string; name: string; email: string } | null = null
    if (viewerIsTeam && tx.user_id) {
      const txOwner = await getUserById(String(tx.user_id))
      if (txOwner) {
        customer = {
          id: txOwner.id,
          name: `${txOwner.first_name} ${txOwner.last_name}`.trim() || txOwner.email,
          email: txOwner.email,
        }
      }
    }

    const amount = Number(tx.amount) || 0
    const refs = [tx.payment_reference, tx.paystack_reference].filter(
      (r): r is string => Boolean(r),
    )
    const uniqueRefs = [...new Set(refs)]

    // Attach invoice record if generated
    let invoice = null
    try {
      const invRes = await query<{
        id: number | string
        invoice_number: string
        amount: number
        status: string
        items: unknown
        created_at: string
      }>(
        `SELECT id, invoice_number, total AS amount, status, items, created_at
           FROM invoices
          WHERE transaction_id = $1
          LIMIT 1`,
        [tx.id],
      )
      if (invRes.rows[0]) {
        invoice = {
          ...invRes.rows[0],
          amount: Number(invRes.rows[0].amount) || amount,
        }
      }
    } catch (invError) {
      console.error('Attach invoice to transaction error:', invError)
    }

    // If this payment funded an appointment, attach the booking using the
    // transaction owner's user_id so staff/admin also see full appointment details.
    let booking = null
    try {
      if (uniqueRefs.length > 0 && tx.user_id) {
        const bookingResult = await query<{
          id: string
          booking_reference: string
          location_name: string
          location_address: string | null
          appointment_date: string
          appointment_time: string
          total_duration: number
          status: string
        }>(
          `SELECT id, booking_reference, location_name, location_address,
                  to_char(appointment_date, 'YYYY-MM-DD') AS appointment_date,
                  appointment_time, total_duration, status
             FROM bookings
            WHERE user_id = $1 AND payment_reference = ANY($2)
            ORDER BY created_at DESC
            LIMIT 1`,
          [String(tx.user_id), uniqueRefs],
        )
        const row = bookingResult.rows[0]
        if (row) {
          const servicesResult = await query<{
            treatment_name: string
            duration: number
          }>(
            `SELECT treatment_name, duration
               FROM booking_services
              WHERE booking_id = $1
              ORDER BY created_at ASC`,
            [row.id],
          )
          booking = { ...row, services: servicesResult.rows }
        }
      }
    } catch (bookingError) {
      console.error('Attach booking to transaction error:', bookingError)
    }

    // If this payment was for a gift card, attach the gift_card_requests
    // row (falling back to metadata.itemDetails when newly paid via wallet
    // or before row lookup).
    let giftCard = null
    try {
      if (uniqueRefs.length > 0) {
        await ensureGiftCardSchema()
        const gcResult = await query<{
          id: number
          recipient_name: string
          recipient_email: string | null
          sender_name: string | null
          occasion: string | null
          design: string | null
          design_name: string | null
          font: string | null
          font_name: string | null
          personal_message: string | null
          delivery_method: string | null
          delivery_date: string | null
          status: string | null
          payment_status: string | null
          invoice_number: string | null
          recipient_notified_at: string | null
        }>(
          `SELECT id, recipient_name, recipient_email, sender_name, occasion, design, design_name,
                  font, font_name, personal_message, delivery_method,
                  to_char(delivery_date, 'YYYY-MM-DD') AS delivery_date,
                  status, payment_status, invoice_number, recipient_notified_at
             FROM gift_card_requests
            WHERE payment_reference = ANY($1)
            LIMIT 1`,
          [uniqueRefs],
        )
        if (gcResult.rows[0]) {
          giftCard = gcResult.rows[0]
        }
      }
      if (!giftCard) {
        const rawMeta = tx.metadata as unknown
        let meta: { type?: string; item_type?: string; itemDetails?: Record<string, unknown> } | null = null
        if (typeof rawMeta === 'string') {
          try {
            meta = JSON.parse(rawMeta) as { type?: string; item_type?: string; itemDetails?: Record<string, unknown> }
          } catch {
            meta = null
          }
        } else if (rawMeta && typeof rawMeta === 'object') {
          meta = rawMeta as { type?: string; item_type?: string; itemDetails?: Record<string, unknown> }
        }
        const isGiftCardTx =
          meta?.type === 'gift_card' ||
          meta?.item_type === 'gift_card' ||
          (tx.description || '').toLowerCase().includes('gift card')

        if (isGiftCardTx && tx.status === 'completed') {
          const repaired = await ensureGiftCardRowForTransaction(tx, {
            invoiceNumber: invoice?.invoice_number ?? null,
          }).catch(() => null)
          if (repaired?.request) {
            giftCard = {
              id: repaired.request.id,
              recipient_name: repaired.request.recipient_name,
              recipient_email: repaired.request.recipient_email,
              sender_name: repaired.request.sender_name,
              occasion: repaired.request.occasion,
              design: repaired.request.design,
              design_name: repaired.request.design_name,
              font: repaired.request.font,
              font_name: repaired.request.font_name,
              personal_message: repaired.request.personal_message,
              delivery_method: repaired.request.delivery_method,
              delivery_date: repaired.request.delivery_date,
              status: repaired.request.status,
              payment_status: repaired.request.payment_status,
              invoice_number: repaired.request.invoice_number,
              recipient_notified_at: repaired.request.recipient_notified_at ?? null,
            }
          }
        }

        if (!giftCard && isGiftCardTx && meta?.itemDetails) {
          giftCard = {
            recipient_name: String(meta.itemDetails.recipientName || 'Recipient'),
            recipient_email: meta.itemDetails.recipientEmail ? String(meta.itemDetails.recipientEmail) : null,
            sender_name: meta.itemDetails.senderName ? String(meta.itemDetails.senderName) : null,
            occasion: meta.itemDetails.occasion ? String(meta.itemDetails.occasion) : null,
            design: meta.itemDetails.design ? String(meta.itemDetails.design) : null,
            design_name: meta.itemDetails.designName
              ? String(meta.itemDetails.designName)
              : meta.itemDetails.design
                ? String(meta.itemDetails.design)
                : null,
            font: meta.itemDetails.font ? String(meta.itemDetails.font) : null,
            font_name: meta.itemDetails.fontName ? String(meta.itemDetails.fontName) : null,
            personal_message: meta.itemDetails.personalMessage
              ? String(meta.itemDetails.personalMessage)
              : null,
            delivery_method: meta.itemDetails.deliveryMethod ? String(meta.itemDetails.deliveryMethod) : null,
            delivery_date: meta.itemDetails.deliveryDate ? String(meta.itemDetails.deliveryDate) : null,
            status: tx.status === 'completed' ? 'processing' : tx.status,
            payment_status: tx.status === 'completed' ? 'paid' : 'unpaid',
            invoice_number: invoice?.invoice_number ?? null,
            recipient_notified_at: null,
          }
        }
      }
    } catch (gcError) {
      console.error('Attach giftCard to transaction error:', gcError)
    }

    return NextResponse.json({
      success: true,
      viewerIsTeam,
      transaction: {
        ...tx,
        amount,
        formattedAmount: formatCurrency(amount, tx.currency),
        invoice,
        booking,
        giftCard,
        customer,
      },
    })
  } catch (error) {
    console.error('Get transaction by reference error:', error)
    return NextResponse.json(
      { error: 'Failed to load transaction' },
      { status: 500 },
    )
  }
}
