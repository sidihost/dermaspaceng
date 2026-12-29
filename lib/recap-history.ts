import 'server-only'
import { sql } from '@/lib/db'

/**
 * True once a member has actually been to the spa. A booking that is still
 * ahead is not history yet, so someone who has just joined and booked their
 * first visit is never shown an empty recap.
 *
 * Every place that offers a recap (dashboard cards, popup, birthday email,
 * story pages) asks this one question, so they always agree.
 */
export async function hasPastVisit(userId: string): Promise<boolean> {
  try {
    const rows = await sql`
      SELECT EXISTS (
        SELECT 1
        FROM bookings
        WHERE user_id = ${userId}
          AND (
            status = 'completed'
            OR (
              status = 'confirmed'
              AND appointment_date < (NOW() AT TIME ZONE 'Africa/Lagos')::date
            )
          )
      ) AS has_visit
    `
    return rows[0]?.has_visit === true
  } catch (err) {
    console.warn('[recap-history] lookup failed, treating as no history', err)
    return false
  }
}
