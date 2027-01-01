import { sql } from '@/lib/db'

/** All capacity-increasing updates use the same SERIALIZABLE protocol as
 * createPendingBooking. Neon HTTP calls do not share a transaction/session. */
async function retry<T>(operation: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try { return await operation() } catch (error) {
      const code = (error as { code?: string }).code
      if ((code === '40001' || code === '40P01') && attempt < 4) continue
      throw error
    }
  }
}

export async function moveBooking(bookingId: string, date: string, time: string): Promise<boolean> {
  return retry(async () => {
    const [rows] = await sql.transaction([sql`
      UPDATE bookings b
      SET appointment_date = ${date}::date, appointment_time = ${time}, updated_at = NOW()
      FROM booking_locations l
      WHERE b.id = ${bookingId} AND l.id = b.location_id
        AND b.status IN ('pending', 'confirmed')
        AND (
          (b.appointment_date = ${date}::date AND b.appointment_time = ${time})
          OR (
            SELECT count(*) FROM bookings occupied
            WHERE occupied.id <> b.id AND occupied.location_id = b.location_id
              AND occupied.appointment_date = ${date}::date
              AND occupied.status IN ('pending', 'confirmed', 'completed')
              AND occupied.appointment_time::time < (${time}::time + b.total_duration * interval '1 minute')
              AND occupied.appointment_time::time + occupied.total_duration * interval '1 minute' > ${time}::time
          ) < l.slots_per_window
        )
      RETURNING b.id
    `], { isolationLevel: 'Serializable' })
    return rows.length > 0
  })
}

export async function setBookingStatus(bookingId: string, status: string, reason: string | null = null): Promise<boolean> {
  return retry(async () => {
    const [rows] = await sql.transaction([sql`
      UPDATE bookings b
      SET status = ${status},
          cancellation_reason = CASE WHEN ${status}::text = 'cancelled' THEN ${reason}::text ELSE b.cancellation_reason END,
          cancelled_at = CASE WHEN ${status}::text = 'cancelled' THEN NOW() ELSE b.cancelled_at END,
          completed_at = CASE WHEN ${status}::text = 'completed' THEN NOW() ELSE b.completed_at END,
          updated_at = NOW()
      WHERE b.id = ${bookingId}
        AND (
          ${status}::text NOT IN ('pending', 'confirmed', 'completed')
          OR b.status IN ('pending', 'confirmed', 'completed')
          OR (
            SELECT count(*) FROM bookings occupied
            WHERE occupied.id <> b.id AND occupied.location_id = b.location_id
              AND occupied.appointment_date = b.appointment_date
              AND occupied.status IN ('pending', 'confirmed', 'completed')
              AND occupied.appointment_time::time < (b.appointment_time::time + b.total_duration * interval '1 minute')
              AND occupied.appointment_time::time + occupied.total_duration * interval '1 minute' > b.appointment_time::time
          ) < (SELECT slots_per_window FROM booking_locations WHERE id = b.location_id)
        )
      RETURNING b.id
    `], { isolationLevel: 'Serializable' })
    return rows.length > 0
  })
}
