import { sql } from './db'
import { isFeatureEnabled } from './feature-flags'

/** Same gates for normal notifications, chat replies and explicit self-tests. */
export async function isUserPushAllowed(userId: string): Promise<boolean> {
  if (!(await isFeatureEnabled('push_notifs'))) return false
  try {
    const rows = await sql`SELECT push_enabled FROM notification_preferences WHERE user_id = ${userId}`
    if (rows.length && !Boolean(rows[0].push_enabled)) return false
  } catch { /* optional legacy table */ }
  try {
    const rows = await sql`SELECT push_notifications FROM wallet_settings WHERE user_id = ${userId}`
    if (rows.length && rows[0].push_notifications === false) return false
  } catch { /* optional legacy table */ }
  return true
}
