import { sql, isDatabaseConfigured } from './db'
import { consultationDateError } from './consultation-mode'
import {
  consultationSlots,
  isFutureConsultationSlot,
  normalizeConsultationLocation,
  normalizeConsultationTime,
} from './consultation-slots'

export class ConsultationSlotError extends Error {
  constructor(
    message: string,
    public status = 409,
  ) {
    super(message)
  }
}

// Kept identical in scripts/671-consultation-slot-uniqueness.sql. Expressions
// normalise historical rows without rewriting customer data or needing a migration.
export const branchKey = (column: string) =>
  `CASE lower(split_part(btrim(${column}), ' - ', 1)) WHEN 'victoria island' THEN 'vi' ELSE lower(split_part(btrim(${column}), ' - ', 1)) END`
export const timeKey = (column: string) => {
  const t = `lower(regexp_replace(btrim(${column}), '\\s', '', 'g'))`
  const h = `split_part(${t}, ':', 1)::int`
  return `CASE WHEN ${t} ~ '^(0?[1-9]|1[0-2]):[0-5][0-9](:00)?(am|pm)$' THEN ((${h} % 12) + CASE WHEN right(${t},2) = 'pm' THEN 12 ELSE 0 END) * 60 + substring(split_part(${t}, ':', 2) from 1 for 2)::int WHEN ${t} ~ '^([01]?[0-9]|2[0-3]):[0-5][0-9](:00)?$' THEN ${h} * 60 + substring(split_part(${t}, ':', 2) from 1 for 2)::int ELSE NULL END`
}

export function validateConsultationSlot(
  location: unknown,
  date: unknown,
  time: unknown,
  now = new Date(),
) {
  const branch = normalizeConsultationLocation(location)
  const day = typeof date === 'string' ? date : ''
  const slot = normalizeConsultationTime(time)
  const dateError = consultationDateError(
    day,
    new Date(now.getTime() + 3600000).toISOString().slice(0, 10),
  )
  if (
    !branch ||
    dateError ||
    !slot ||
    !consultationSlots(day).includes(slot) ||
    !isFutureConsultationSlot(day, slot, now)
  ) {
    throw new ConsultationSlotError(
      dateError ||
        'Please choose an available future consultation time and branch.',
      400,
    )
  }
  return { branch, date: day, time: slot }
}

/** Neon HTTP transaction: one request, real SERIALIZABLE isolation, retry from
 * a fresh snapshot. Never emulate a transaction with separate BEGIN/COMMIT calls.
 * PostgreSQL predicate locks protect the absent slot even before the index exists.
 */
async function serializable(text: string, params: unknown[]) {
  if (!isDatabaseConfigured())
    throw new Error('Consultation database is not configured')
  for (let attempt = 0; ; attempt++) {
    try {
      const [rows] = await sql.transaction([sql.query(text, params)], {
        isolationLevel: 'Serializable',
      })
      return rows
    } catch (error) {
      const code = (error as { code?: string }).code
      if ((code === '40001' || code === '40P01') && attempt < 4) continue
      if (code === '23505')
        throw new ConsultationSlotError(
          'That time was just booked. Please choose another slot.',
        )
      throw error
    }
  }
}

export async function createConsultation(row: Record<string, unknown>) {
  const slot = validateConsultationSlot(
    row.location,
    row.appointment_date,
    row.appointment_time,
  )
  const data = {
    ...row,
    location: slot.branch,
    appointment_date: slot.date,
    appointment_time: slot.time,
    status: 'pending',
  }
  const columns = Object.keys(data)
  // Only server-owned column names may be interpolated. Values are always parameters.
  if (columns.some((c) => !/^[a-z_]+$/.test(c)))
    throw new Error('Invalid consultation column')
  const params = Object.values(data)
  const offset = params.length
  const minutes =
    Number(slot.time.slice(0, 2)) * 60 + Number(slot.time.slice(3))
  const rows = await serializable(
    `INSERT INTO consultations (${columns.join(', ')})
    SELECT ${params.map((_, i) => `$${i + 1}`).join(', ')}
    WHERE NOT EXISTS (SELECT 1 FROM consultations c WHERE ${branchKey('c.location')} = $${offset + 1}
      AND c.appointment_date = $${offset + 2}::date AND ${timeKey('c.appointment_time')} = $${offset + 3}::int
      AND c.status IS DISTINCT FROM 'cancelled') RETURNING id`,
    [...params, slot.branch, slot.date, minutes],
  )
  if (!rows.length)
    throw new ConsultationSlotError(
      'That time was just booked. Please choose another slot.',
    )
  return rows[0]
}

// Only restoring a cancelled row claims a slot. Active rows already hold theirs,
// so staff can still confirm or complete bookings that clashed before this guard.
export async function updateConsultationStatus(id: string, status: string) {
  const rows = await serializable(
    `UPDATE consultations c SET status = $2, updated_at = NOW()
    WHERE c.id = $1 AND ($2 = 'cancelled' OR c.status IS DISTINCT FROM 'cancelled' OR NOT EXISTS (
      SELECT 1 FROM consultations other WHERE other.id <> c.id
      AND other.appointment_date = c.appointment_date
      AND ${branchKey('other.location')} = ${branchKey('c.location')}
      AND ${timeKey('other.appointment_time')} = ${timeKey('c.appointment_time')}
      AND other.status IS DISTINCT FROM 'cancelled')) RETURNING c.id`,
    [id, status],
  )
  if (!rows.length)
    throw new ConsultationSlotError(
      'Consultation not found, or its slot is already taken. Refresh and choose another time.',
    )
}

export async function takenConsultationTimes(
  branch: string,
  date: string,
): Promise<string[]> {
  if (!isDatabaseConfigured())
    throw new Error('Consultation database is not configured')
  const rows = await sql.query(
    `SELECT appointment_time FROM consultations WHERE ${branchKey('location')} = $1 AND appointment_date = $2::date AND status IS DISTINCT FROM 'cancelled'`,
    [branch, date],
  )
  return [
    ...new Set(
      rows
        .map((row) => normalizeConsultationTime(row.appointment_time))
        .filter((t): t is string => Boolean(t)),
    ),
  ]
}
