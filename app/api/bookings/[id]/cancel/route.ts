import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { getBookingByReference, getBookingById } from '@/lib/booking'
import { cancelVisitForCustomer } from '@/lib/booking-changes'
import { VISIT_NOTICE_HOURS, isPastNoticePeriod } from '@/lib/visit-notice'

// POST /api/bookings/[id]/cancel
//
// Owner-only cancellation. The refund itself lives in lib/booking-changes.ts,
// which Derma AI uses too. Refund policy:
//   - Wallet payments → full refund credited back to the wallet.
//   - Paystack payments → we mark the booking cancelled but DO NOT
//     auto-refund. Card refunds go through Paystack's dashboard
//     after staff review. The booking row's `cancellation_reason`
//     captures why; `payment_status` becomes 'refunded' once the
//     refund actually clears (via webhook in a future iteration).
//
// In either case we enforce a 12-hour cutoff: you can't cancel less
// than 12 hours before your appointment online — the customer has to
// call the front desk for late cancels, where staff can decide on
// a case-by-case basis.

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })
    }
    const { id } = await params

    const booking = id.startsWith('DS-')
      ? await getBookingByReference(id, user.id)
      : await getBookingById(id, user.id)
    if (!booking) {
      return NextResponse.json({ error: 'Booking not found.' }, { status: 404 })
    }
    if (booking.status === 'cancelled') {
      return NextResponse.json(
        { error: 'This booking is already cancelled.' },
        { status: 400 },
      )
    }
    if (booking.status === 'completed') {
      return NextResponse.json(
        { error: 'Completed bookings cannot be cancelled.' },
        { status: 400 },
      )
    }

    if (
      isPastNoticePeriod({
        date: booking.appointment_date,
        time: booking.appointment_time,
        status: booking.status,
      })
    ) {
      return NextResponse.json(
        {
          error: `Online cancellation is closed within ${VISIT_NOTICE_HOURS} hours of your appointment. Please call the spa.`,
        },
        { status: 400 },
      )
    }

    let body: { reason?: string } = {}
    try {
      body = await request.json()
    } catch {}

    const result = await cancelVisitForCustomer({ booking, user, reason: body.reason })
    if (!result.ok) {
      return NextResponse.json(
        { error: 'Could not cancel booking.' },
        { status: 400 },
      )
    }
    if (result.refundFailed) {
      return NextResponse.json(
        {
          error:
            'Booking cancelled but refund could not be processed automatically. Our team will reach out.',
        },
        { status: 500 },
      )
    }

    return NextResponse.json({
      ok: true,
      refundKobo: result.refundKobo,
      paymentMethod: result.paymentMethod,
      bookingReference: result.bookingReference,
    })
  } catch (err) {
    console.error('[bookings.cancel] failed', err)
    return NextResponse.json(
      { error: 'Cancellation failed.' },
      { status: 500 },
    )
  }
}
