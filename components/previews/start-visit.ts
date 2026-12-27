import type { BookingDraft } from '@/components/booking/wizard/use-booking-draft'

/** Continue the actual Location step. Never pick a treatment or date for
 * the visitor. Returning null resumes a later step without rewriting it. */
export function visitDraft(
  locationId: string,
  saved: BookingDraft | null,
): Omit<BookingDraft, 'savedAt'> | null {
  if (saved?.locationId === locationId) {
    if (saved.step !== 'location') return null
    return { ...saved, step: 'services' }
  }
  // A different branch may offer different treatments and times.
  return {
    step: 'services',
    locationId,
    services: [],
    date: null,
    time: null,
    customerName: saved?.customerName ?? '',
    customerEmail: saved?.customerEmail ?? '',
    customerPhone: saved?.customerPhone ?? '',
    notes: saved?.notes ?? '',
    paymentMethod: saved?.paymentMethod ?? 'paystack',
    voucher: null,
    recurrence: saved?.recurrence ?? 'none',
    recurrenceCustom: saved?.recurrenceCustom ?? '',
  }
}
