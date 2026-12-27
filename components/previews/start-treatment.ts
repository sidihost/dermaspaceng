import type { BookingDraft } from '@/components/booking/wizard/use-booking-draft'
import type { WizardServiceChoice } from '@/components/booking/wizard/types'
import { visitDraft } from './start-visit'

/**
 * Carry the branch and treatment tapped on the homepage into /booking, so the
 * visitor lands on choosing a time. Returning null leaves a draft that already
 * holds this exact visit alone, however far along it is.
 */
export function treatmentDraft(
  locationId: string,
  choice: WizardServiceChoice,
  saved: BookingDraft | null,
): Omit<BookingDraft, 'savedAt'> | null {
  const sameBranch = saved?.locationId === locationId
  const already = saved?.services.some(
    (s) => s.categoryId === choice.categoryId && s.treatmentId === choice.treatmentId,
  )
  if (sameBranch && already && saved?.step !== 'location' && saved?.step !== 'services') return null

  const base = sameBranch && saved ? saved : visitDraft(locationId, saved)!
  return {
    ...base,
    step: 'datetime',
    locationId,
    services: sameBranch && saved ? (already ? saved.services : [...saved.services, choice]) : [choice],
    // The visit got longer or moved, so an earlier time may no longer fit.
    date: null,
    time: null,
  }
}
