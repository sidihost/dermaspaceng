import { sql } from './db'

export const DEFAULT_ADMIN_NOTIFICATIONS = {
  emailNotifications: true,
  newUserAlerts: true,
  complaintAlerts: true,
  giftCardAlerts: true,
  consultationAlerts: true,
}
export type AdminNotificationPreferences = typeof DEFAULT_ADMIN_NOTIFICATIONS
export type AdminAlertCategory = Exclude<keyof AdminNotificationPreferences, 'emailNotifications'>

export function normaliseAdminNotifications(input: unknown): AdminNotificationPreferences {
  const value = input && typeof input === 'object' ? input as Record<string, unknown> : {}
  return Object.fromEntries(
    Object.entries(DEFAULT_ADMIN_NOTIFICATIONS).map(([key, fallback]) => [
      key, typeof value[key] === 'boolean' ? value[key] : fallback,
    ]),
  ) as AdminNotificationPreferences
}

/** Shared team settings. No cache: a saved switch applies to the next event.
 * Fail open so a settings outage cannot silently lose operational alerts.
 */
export async function readAdminNotificationPreferences(): Promise<AdminNotificationPreferences> {
  try {
    const rows = await sql`
      SELECT value FROM app_settings WHERE key = 'admin.notifications' LIMIT 1
    ` as Array<{ value: unknown }>
    return normaliseAdminNotifications(rows[0]?.value)
  } catch (error) {
    console.warn('[admin-alerts] preferences unavailable; keeping alerts enabled', error)
    return { ...DEFAULT_ADMIN_NOTIFICATIONS }
  }
}

export function adminAlertEmailAllowed(prefs: AdminNotificationPreferences, category: AdminAlertCategory) {
  return prefs.emailNotifications && prefs[category]
}
