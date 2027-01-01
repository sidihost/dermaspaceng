import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import {
  createPendingBooking,
  setBookingPaymentReference,
  confirmBookingPayment,
  cancelBooking,
  payBookingWithWallet,
  koboToNaira,
  totalKobo as sumLineItems,
  resolveServices,
} from '@/lib/booking'
import { initializePayment, generateReference } from '@/lib/paystack'
import { isFeatureEnabled } from '@/lib/feature-flags'
import { validateVoucher } from '@/lib/vouchers'

// POST /api/bookings/initiate
//
// Body:
//   {
//     locationId: string,
//     appointmentDate: 'YYYY-MM-DD',
//     appointmentTime: 'HH:MM',
//     services: [{ categoryId, treatmentId }, ...],
//     customerName, customerEmail, customerPhone,
//     notes?: string,
//     paymentMethod: 'wallet' | 'paystack',
//   }
//
// What it does, in order:
//   1. Hard gate on the `booking` feature flag — if booking is paused
//      site-wide we refuse here, even though the UI shouldn't have
//      let the customer reach this point.
//   2. Auth check (the catalog and slot grid are public; *paying* is not).
//   3. Create a `pending` booking under a transactional row lock so
//      we never oversell a slot.
//   4. Settle payment:
//        - Wallet → debit immediately, flip booking to confirmed,
//          return `{ status: 'paid', redirect: '/booking/<ref>' }`.
//          If debit fails (e.g. insufficient funds), undo the booking
//          (cancel) and surface the error.
//        - Paystack → call `transaction/initialize`, store the returned
//          reference on the booking row, return `{ status: 'redirect',
//          authorizationUrl }`. The booking stays `pending` until the
//          webhook (or /verify) fires.
export async function POST(request: NextRequest) {
  try {
    if (!(await isFeatureEnabled('booking'))) {
      return NextResponse.json(
        { error: 'Online booking is paused. Please use WhatsApp or call us.' },
        { status: 503 },
      )
    }

    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json(
        { error: 'Please sign in to book.' },
        { status: 401 },
      )
    }

    const body = await request.json().catch(() => null)
    if (!body) {
      return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })
    }
    const {
      locationId,
      appointmentDate,
      appointmentTime,
      services,
      customerName,
      customerEmail,
      customerPhone,
      notes,
      paymentMethod,
      voucherCode,
    } = body as {
      locationId?: string
      appointmentDate?: string
      appointmentTime?: string
      services?: Array<{
        categoryId: string
        treatmentId: string
        /** Exact bookable option (e.g. massage session length /
         *  couple) — resolved server-side against the treatment's
         *  `variants` so we bill the variant price, never the
         *  treatment-level "from" price. */
        variantId?: string
      }>
      customerName?: string
      customerEmail?: string
      customerPhone?: string
      notes?: string
      paymentMethod?: 'wallet' | 'paystack'
      voucherCode?: string | null
    }

    // Required-field validation. We don't accept partial drafts here —
    // the wizard collects everything before calling us.
    if (
      !locationId ||
      !appointmentDate ||
      !appointmentTime ||
      !Array.isArray(services) ||
      services.length === 0 ||
      !customerName ||
      !customerEmail ||
      !customerPhone ||
      (paymentMethod !== 'wallet' && paymentMethod !== 'paystack')
    ) {
      return NextResponse.json({ error: 'Missing required fields.' }, { status: 400 })
    }

    // Step 0 — re-validate the voucher SERVER-SIDE.
    //
    // The wizard validates the code as soon as the customer enters it
    // (so they see "20% off applied!" instantly), but we deliberately
    // do NOT trust that result here: the customer could craft a
    // different request, or the voucher could have been disabled /
    // exhausted between client validation and submit. We re-resolve
    // the same services the customer is about to book, sum them in
    // kobo to compute the subtotal, then call the same library the
    // /api/vouchers/validate route uses. Discount is converted
    // kobo ↔ naira at the lib boundary (vouchers store in naira).
    let voucherSnapshot: {
      voucherId: string
      voucherCode: string
      discountKobo: number
    } | null = null
    if (voucherCode && voucherCode.trim()) {
      const { resolved, error: svcErr } = await resolveServices(services)
      if (svcErr) {
        return NextResponse.json({ error: svcErr }, { status: 400 })
      }
      const subtotalKobo = sumLineItems(resolved)
      const result = await validateVoucher({
        code: voucherCode.trim(),
        subtotal: koboToNaira(subtotalKobo),
        userId: user.id,
      })
      if (result.valid === false) {
        return NextResponse.json({ error: result.reason }, { status: 400 })
      }
      voucherSnapshot = {
        voucherId: result.voucher.id,
        voucherCode: result.voucher.code,
        // `result.discount` is in naira (rounded). Convert to kobo
        // for the booking layer, which lives in kobo end-to-end.
        discountKobo: Math.round(result.discount * 100),
      }
    }

    // Step 1 — create the pending booking. Throws on any issue
    // (slot taken, closed day, past time, …) with a friendly message.
    let pending
    try {
      pending = await createPendingBooking({
        userId: user.id,
        locationId,
        appointmentDate,
        appointmentTime,
        services,
        customerName,
        customerEmail,
        customerPhone,
        notes: notes || null,
        paymentMethod,
        voucher: voucherSnapshot,
      })
    } catch (err: any) {
      return NextResponse.json(
        { error: err?.message || 'Could not create booking.' },
        { status: 400 },
      )
    }

    // Step 2 — settle payment.

    // Edge case: a 100% voucher reduces the total to 0. Both Paystack
    // (refuses zero-amount transactions) and our wallet path (insists
    // on a positive debit) would fail here, so we short-circuit and
    // confirm the booking directly. We still stamp a synthetic
    // reference so the row is queryable, and we still go through
    // `confirmBookingPayment` so the voucher gets redeemed via the
    // shared post-confirm hook.
    if (pending.totalKobo === 0) {
      const freeRef = `FREE_BK_${pending.bookingId.slice(0, 8)}_${Date.now()}`
      await setBookingPaymentReference(pending.bookingId, freeRef)
      await confirmBookingPayment({
        paymentReference: freeRef,
        // Mark as wallet so reporting groups it with non-card revenue
        // (it was effectively a comped session via voucher).
        paymentMethod: 'wallet',
      })
      return NextResponse.json({
        status: 'paid',
        bookingReference: pending.bookingReference,
        redirect: `/booking/${pending.bookingReference}?status=success`,
      })
    }

    if (paymentMethod === 'wallet') {
      const walletRef = `WAL_BK_${pending.bookingId}`
      try {
        const paid = await payBookingWithWallet({
          bookingId: pending.bookingId,
          userId: user.id,
          paymentReference: walletRef,
        })
        if (!paid) {
          // Release only a still-pending, unpaid booking. Another payment
          // or an admin action may have won a race with this request.
          await cancelBooking({
            bookingId: pending.bookingId,
            reason: 'Wallet payment could not be made',
            onlyIfUnpaid: true,
          }).catch(() => {})
          return NextResponse.json(
            { error: 'Wallet payment could not be made. Check your balance and try again.' },
            { status: 400 },
          )
        }
      } catch (err) {
        console.error('[bookings.initiate] wallet payment outcome unknown', err)
        // The HTTP response may be lost after commit. This conditional
        // cleanup waits for an in-flight payment and rechecks its state:
        // it can release an unpaid hold, but never cancel a paid booking.
        await cancelBooking({
          bookingId: pending.bookingId,
          reason: 'Wallet payment could not be verified',
          onlyIfUnpaid: true,
        }).catch(() => {})
        return NextResponse.json(
          { error: 'Could not verify wallet payment. Check your bookings before trying again.' },
          { status: 503 },
        )
      }

      return NextResponse.json({
        status: 'paid',
        bookingReference: pending.bookingReference,
        redirect: `/booking/${pending.bookingReference}?status=success`,
      })
    }

    // Paystack flow.
    const paystackRef = generateReference('BK')
    await setBookingPaymentReference(pending.bookingId, paystackRef)

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin
    const init = await initializePayment({
      email: customerEmail,
      amount: pending.totalKobo, // Paystack expects kobo
      reference: paystackRef,
      callbackUrl: `${appUrl}/booking/verify`,
      metadata: {
        type: 'booking',
        booking_id: pending.bookingId,
        booking_reference: pending.bookingReference,
        user_id: user.id,
      },
    })

    if (!init || init.status === false || !init.data?.authorization_url) {
      // Paystack init failed — release the slot.
      await cancelBooking({
        bookingId: pending.bookingId,
        reason: 'Paystack init failed',
      }).catch(() => {})
      return NextResponse.json(
        { error: init?.message || 'Could not start payment. Please try again.' },
        { status: 502 },
      )
    }

    return NextResponse.json({
      status: 'redirect',
      bookingReference: pending.bookingReference,
      authorizationUrl: init.data.authorization_url,
      reference: paystackRef,
    })
  } catch (err) {
    console.error('[bookings.initiate] unexpected', err)
    return NextResponse.json({ error: 'Could not start booking.' }, { status: 500 })
  }
}
