export interface LoginHour {
  /** Start of the hour, ISO timestamp. */
  at: string
  signins: number
  failed: number
}

/**
 * Put the last 24 hours onto a clock face: index 0 is midnight, in the
 * viewer's own time zone. A rolling day touches 25 clock hours, so its first
 * and last part-hours share a slot and the totals still add up.
 */
export function bucketLoginHours(
  hours: LoginHour[],
  hourOf: (at: string) => number = (at) => new Date(at).getHours(),
): Array<{ signins: number; failed: number }> {
  const out = Array.from({ length: 24 }, () => ({ signins: 0, failed: 0 }))
  for (const h of hours) {
    const slot = out[hourOf(h.at)]
    if (!slot) continue
    slot.signins += h.signins
    slot.failed += h.failed
  }
  return out
}

export function formatClockHour(hour: number): string {
  return `${hour % 12 || 12}${hour < 12 ? 'am' : 'pm'}`
}

/** "Today", "Yesterday" or a date, for grouping a list by day. */
export function dayLabel(at: string, now: Date = new Date()): string {
  const date = new Date(at)
  const start = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((start(now) - start(date)) / 86_400_000)
  if (days === 0) return 'Today'
  if (days === 1) return 'Yesterday'
  return date.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' as const } : {}),
  })
}
