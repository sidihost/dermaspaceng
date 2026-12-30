// ---------------------------------------------------------------------------
// The notice a visit needs, as written on /terms and on the booking review
// step: 12 hours to cancel or move it online. Pure, so the booking page, the
// API routes and Derma AI's cards share one answer.
// ---------------------------------------------------------------------------

export const VISIT_NOTICE_HOURS = 12

/** What Derma AI says when a visit is too close to change online. */
export const LATE_CHANGE_MESSAGE = `Online changes close ${VISIT_NOTICE_HOURS} hours before a visit. Please call us on +234 906 183 6625 and we will help.`

const LAGOS_OFFSET_MS = 60 * 60 * 1000 // UTC+1, no DST

/** The Lagos calendar day, YYYY-MM-DD. */
export function lagosToday(now: Date = new Date()): string {
  return new Date(now.getTime() + LAGOS_OFFSET_MS).toISOString().slice(0, 10)
}

/** When a visit starts. Null when the stored date or time cannot be read. */
export function visitStart(date: string, time: string): Date | null {
  const start = new Date(`${date.slice(0, 10)}T${time.slice(0, 5)}:00.000Z`)
  return Number.isNaN(start.getTime()) ? null : new Date(start.getTime() - LAGOS_OFFSET_MS)
}

/**
 * True once a visit is too close to change online. A visit that is still
 * waiting for payment can always be dropped.
 */
export function isPastNoticePeriod(
  visit: { date: string; time: string; status: string },
  now: Date = new Date(),
): boolean {
  if (visit.status === 'pending') return false
  const start = visitStart(visit.date, visit.time)
  if (!start) return false
  return now.getTime() > start.getTime() - VISIT_NOTICE_HOURS * 60 * 60 * 1000
}
