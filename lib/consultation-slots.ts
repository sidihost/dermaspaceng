/** Shared public slot vocabulary. All dates/times are Lagos clinic time (UTC+1). */
export function normalizeConsultationLocation(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const branch = value.trim().toLowerCase().split(' - ')[0]
  if (branch === 'vi' || branch === 'victoria island') return 'vi'
  return branch === 'ikoyi' ? 'ikoyi' : null
}

export function normalizeConsultationTime(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const match = value.trim().match(/^(\d{1,2}):([0-5]\d)(?::00)?\s*(am|pm)?$/i)
  if (!match) return null
  let hour = Number(match[1])
  if (match[3]) {
    if (hour < 1 || hour > 12) return null
    hour = (hour % 12) + (match[3].toLowerCase() === 'pm' ? 12 : 0)
  } else if (hour > 23) return null
  return `${String(hour).padStart(2, '0')}:${match[2]}`
}

export function consultationSlots(date: string): string[] {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay()
  if (![3, 4, 5, 6].includes(day)) return []
  return Array.from({ length: day >= 5 ? 12 : 9 }, (_, i) => `${i + 10}:00`)
}

export function consultationTimeLabel(time: string): string {
  const [hour, minute] = time.split(':').map(Number)
  return `${String(hour % 12 || 12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${hour >= 12 ? 'PM' : 'AM'}`
}

export function isFutureConsultationSlot(
  date: string,
  time: string,
  now = new Date(),
): boolean {
  return new Date(`${date}T${time}:00+01:00`).getTime() > now.getTime()
}
