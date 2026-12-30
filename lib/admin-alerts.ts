import { notifyAdmins } from './notifications'
import { readAdminNotificationPreferences, type AdminAlertCategory } from './admin-alert-preferences'

type AdminAlert = Parameters<typeof notifyAdmins>[0] & {
  category: AdminAlertCategory
  customerName?: string
  customerEmail?: string
  details?: string
  /** Gift cards retain their existing detailed email and existing mailbox. */
  sendEmail?: () => Promise<unknown>
}

const requestTypes = {
  newUserAlerts: 'registration',
  complaintAlerts: 'complaint',
  giftCardAlerts: 'gift_card',
  consultationAlerts: 'consultation',
} as const

/** Only new-item alerts use this gate. Live chat, replies, appeals and
 * customer/security messages deliberately keep their existing dispatch paths.
 */
export async function notifyAdminAlert(opts: AdminAlert): Promise<void> {
  try {
    const prefs = await readAdminNotificationPreferences()
    if (!prefs[opts.category]) return

    const { category, sendEmail, customerName, customerEmail, details, ...notification } = opts
    // Run independently: a failed mailbox must not prevent the bell or push.
    const bell = notifyAdmins({
      ...notification,
      push: opts.push ?? true,
    }).catch((error) => { console.error('[admin-alerts] notification failed', error) })
    const email = async () => {
      if (!prefs.emailNotifications) return
      try {
        if (sendEmail) {
          await sendEmail()
        } else {
          const { sendAdminNewRequestNotification } = await import('./email')
          await sendAdminNewRequestNotification({
            adminEmail: process.env.ADMIN_NOTIFICATIONS_EMAIL || 'hello@dermaspaceng.com',
            requestType: requestTypes[category],
            customerName: customerName ?? opts.title,
            customerEmail: customerEmail ?? '',
            details: details ?? opts.message,
            actionUrl: opts.actionUrl ?? undefined,
          })
        }
      } catch (error) { console.error('[admin-alerts] email failed', error) }
    }
    await Promise.all([bell, email()])
  } catch (error) {
    console.error('[admin-alerts] dispatch failed', error)
  }
}
