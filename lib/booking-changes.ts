import 'server-only'
import { sql } from '@/lib/db'
import { cancelBooking, koboToNaira, type Booking } from '@/lib/booking'
import { cancelBookingReminder } from '@/lib/reminders'

export type CustomerCancelResult =
  | {
      ok: true
      refundKobo: number
      paymentMethod: 'wallet' | 'paystack' | null
      bookingReference: string | null
      /** The visit is cancelled, but the wallet credit needs our team. */
      refundFailed?: boolean
    }
  | { ok: false }

/**
 * Cancels a visit for its own customer. The website and Derma AI both use
 * this, so a visit cancelled in the chat gets the same wallet refund,
 * confirmation email and stopped reminder as one cancelled on the booking
 * page. The caller checks ownership and the notice period first.
 *
 * Refunds: a wallet payment goes back to the wallet straight away. A Paystack
 * payment is left for our team to return after review.
 */
export async function cancelVisitForCustomer(args: {
  booking: Booking
  user: { id: string; email: string }
  reason?: string | null
}): Promise<CustomerCancelResult> {
  const { booking, user } = args
  const result = await cancelBooking({
    bookingId: booking.id,
    reason: args.reason || 'Customer cancellation',
  })
  if (!result.ok) return { ok: false }

  let refundFailed = false
  if (result.paymentMethod === 'wallet' && result.refundKobo > 0) {
    const naira = koboToNaira(result.refundKobo)
    const refundRef = `WAL_RF_${booking.id.slice(0, 8)}_${Date.now()}`
    try {
      // One statement, because the database driver runs every call on its own:
      // the credit, its transaction row and the booking flag land together or
      // not at all.
      const refunded = await sql`
        WITH credited AS (
          UPDATE wallets
          SET balance = balance + ${naira}, updated_at = NOW()
          WHERE user_id = ${user.id}
          RETURNING id
        ), entry AS (
          INSERT INTO transactions (
            user_id, wallet_id, reference, type, status, amount, currency,
            payment_method, description, metadata
          )
          SELECT
            ${user.id}, credited.id, ${refundRef}, 'refund', 'completed',
            ${naira}::numeric, 'NGN', 'wallet',
            ${`Refund for booking ${booking.booking_reference}`},
            ${JSON.stringify({ type: 'booking_refund', booking_id: booking.id, booking_reference: booking.booking_reference })}::jsonb
          FROM credited
          RETURNING id
        )
        UPDATE bookings
        SET payment_status = 'refunded', updated_at = NOW()
        WHERE id = ${booking.id} AND EXISTS (SELECT 1 FROM entry)
        RETURNING id
      `
      if (refunded.length === 0) throw new Error('Missing wallet for refund.')
    } catch (err) {
      console.error('[booking-changes] wallet refund failed', err)
      refundFailed = true
      // The booking is already cancelled, so flag the row for a manual refund.
      await sql`
        UPDATE bookings
        SET cancellation_reason = COALESCE(cancellation_reason, '') || ' [REFUND_FAILED]',
            updated_at = NOW()
        WHERE id = ${booking.id}
      `
    }
  }

  // Nobody wants a "see you tomorrow" for a visit they cancelled.
  await cancelBookingReminder(booking.id)

  // Best-effort: a mail problem never undoes the cancellation. Skipped when
  // the refund failed, because the email would promise money that is not there.
  if (!refundFailed) {
    try {
      const { getVisibleEmail } = await import('@/lib/auth-onboarding')
      const recipient =
        getVisibleEmail({ email: booking.customer_email }) || getVisibleEmail(user)
      if (recipient) {
        const { sendBookingCancellation } = await import('@/lib/email')
        await sendBookingCancellation({
          email: recipient,
          customerName: booking.customer_name ?? '',
          bookingReference: result.bookingReference ?? booking.booking_reference,
          appointmentDate: booking.appointment_date
            ? new Date(`${booking.appointment_date}T00:00:00Z`).toLocaleDateString('en-NG', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric',
                timeZone: 'UTC',
              })
            : '',
          appointmentTime: (booking.appointment_time ?? '').toString().slice(0, 5),
          locationName: booking.location_name ?? 'Dermaspace',
          reason: args.reason || null,
          refundKobo: result.refundKobo,
          paymentMethod: result.paymentMethod,
        })
      }
    } catch (mailErr) {
      console.error('[booking-changes] cancellation email failed', mailErr)
    }
  }

  return {
    ok: true,
    refundKobo: result.refundKobo,
    paymentMethod: result.paymentMethod,
    bookingReference: result.bookingReference,
    ...(refundFailed ? { refundFailed } : {}),
  }
}
