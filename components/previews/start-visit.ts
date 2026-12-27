import type { CatalogCategory } from '@/lib/services-catalog'
import type { BookingDraft } from '@/components/booking/wizard/use-booking-draft'
import type { PreviewTreatment } from './preview-data'

type NewDraft = Omit<BookingDraft, 'savedAt'>

/** Turns what someone picked on the homepage into a booking draft, so
 *  /booking opens on the next unanswered step. Contact details from an
 *  earlier draft are kept; its time and voucher belonged to another
 *  visit, so they are not. */
export function visitDraft(
  locationId: string,
  pick: Pick<PreviewTreatment, 'categorySlug' | 'id'>,
  catalog: CatalogCategory[] | undefined,
  saved: BookingDraft | null,
  day: string | null = null,
): NewDraft {
  const category = catalog?.find((c) => c.slug === pick.categorySlug)
  const treatment = category?.treatments.find((t) => t.id === pick.id)
  const allowed = !treatment?.availableLocations?.length || treatment.availableLocations.includes(locationId)
  const option = treatment?.variants?.[0]

  return {
    // Unknown treatment or not offered at this branch: let them choose.
    step: category && treatment && allowed ? 'datetime' : 'services',
    locationId,
    services:
      category && treatment && allowed
        ? [
            {
              categoryId: category.slug,
              categoryName: category.title,
              treatmentId: treatment.id,
              treatmentName: treatment.name,
              variantId: option?.id,
              variantLabel: option?.label,
              duration: parseInt(option?.duration ?? treatment.duration, 10) || 60,
              priceKobo: (option?.price ?? treatment.priceFrom) * 100,
            },
          ]
        : [],
    date: day,
    time: null,
    customerName: saved?.customerName ?? '',
    customerEmail: saved?.customerEmail ?? '',
    customerPhone: saved?.customerPhone ?? '',
    notes: '',
    paymentMethod: saved?.paymentMethod ?? 'paystack',
    voucher: null,
    recurrence: 'none',
    recurrenceCustom: '',
  }
}
