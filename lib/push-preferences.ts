import { sql } from './db'
import { isFeatureEnabled } from './feature-flags'

/** The customer's own choice. Two tables hold it; an "off" in either one wins. */
export async function isPushOptedIn(userId: string): Promise<boolean> {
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

/** Same gates for normal notifications, chat replies and explicit self-tests. */
export async function isUserPushAllowed(userId: string): Promise<boolean> {
  return (await isFeatureEnabled('push_notifs')) && (await isPushOptedIn(userId))
}
