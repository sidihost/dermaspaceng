/** Appointment details for display. Dates are calendar days, so no time zone shift. */
export interface AppointmentWhen {
  day: string
  month: string
  weekday: string
  long: string
  time: string | null
}

/** `date` starts with YYYY-MM-DD; a time after it is used when `time` is missing. */
export function parseAppointment(date?: string | null, time?: string | null): AppointmentWhen | null {
  const match = date?.match(/^(\d{4}-\d{2}-\d{2})(?: (.+))?$/) ?? date?.match(/^(\d{4}-\d{2}-\d{2})T/)
  if (!match) return null
  const d = new Date(`${match[1]}T00:00:00Z`)
  if (isNaN(d.getTime())) return null
  const part = (o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-NG', { ...o, timeZone: 'UTC' })
  return {
    day: String(d.getUTCDate()),
    month: part({ month: 'short' }),
    weekday: part({ weekday: 'long' }),
    long: part({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    time: time?.trim() || match[2]?.trim() || null,
  }
}

const BRANCHES: Record<string, string> = { vi: 'Victoria Island', ikoyi: 'Ikoyi' }

export function branchLabel(location?: string | null): string | null {
  if (!location) return null
  return BRANCHES[location.toLowerCase()] ?? location
}

export function formatLagos(iso?: string | null): string {
  if (!iso) return 'Not recorded'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return 'Not recorded'
  return `${d.toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' })} WAT`
}
