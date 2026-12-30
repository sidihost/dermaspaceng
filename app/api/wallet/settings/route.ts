import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { sql } from '@/lib/db'
import { getOrCreateWalletSettings, updateWalletSettings } from '@/lib/wallet'
import { isPushOptedIn } from '@/lib/push-preferences'

// GET /api/wallet/settings - Get wallet settings
export async function GET() {
  try {
    const user = await getCurrentUser()
    
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    const settings = await getOrCreateWalletSettings(user.id)
    
    return NextResponse.json({
      success: true,
      // Show the switch the way the sender reads it: off in either table is off.
      settings: { ...settings, push_notifications: await isPushOptedIn(String(user.id)) },
    })
  } catch (error) {
    console.error('Get wallet settings error:', error)
    return NextResponse.json(
      { error: 'Failed to get settings' },
      { status: 500 }
    )
  }
}

// PUT /api/wallet/settings - Update wallet settings
export async function PUT(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    const body = await request.json()

    // Strict whitelist of accepted columns. Any other key on the
    // payload is silently dropped — defence against a malicious client
    // tacking on (e.g.) `is_admin` or trying to flip another user's
    // settings through a column we never meant to expose. The list
    // mirrors the four toggles the /dashboard/settings UI ships
    // (Email Notifications, Transaction Alerts, Budget Alerts,
    // Promotional Emails) plus the legacy auto-fund / budget rows.
    const allowedFields = [
      'monthly_budget',
      'budget_alert_threshold',
      'low_balance_alert',
      'email_notifications',
      'push_notifications',
      'transaction_alerts',
      'budget_alerts',
      'promotional_emails',
      'auto_reload_enabled',
      'auto_reload_amount',
      'auto_reload_threshold',
    ]

    // Per-field type coercion. We never want a string like "true"
    // to land in a BOOLEAN column or a NaN to bypass a numeric range.
    const booleanFields = new Set([
      'email_notifications',
      'push_notifications',
      'transaction_alerts',
      'budget_alerts',
      'promotional_emails',
      'auto_reload_enabled',
    ])
    const numericFields = new Set([
      'monthly_budget',
      'budget_alert_threshold',
      'low_balance_alert',
      'auto_reload_amount',
      'auto_reload_threshold',
    ])

    const updates: Record<string, unknown> = {}
    for (const field of allowedFields) {
      if (body[field] === undefined) continue
      const value = body[field]
      if (booleanFields.has(field)) {
        updates[field] = value === true
      } else if (numericFields.has(field)) {
        if (value === null) {
          updates[field] = null
        } else {
          const n = Number(value)
          if (Number.isFinite(n) && n >= 0 && n < 1_000_000_000) {
            updates[field] = n
          }
        }
      } else {
        updates[field] = value
      }
    }
    
    // Customers who never opened their wallet have no row for UPDATE to change.
    await getOrCreateWalletSettings(user.id)
    const updatedSettings = await updateWalletSettings(user.id, updates)
    
    if (!updatedSettings) {
      return NextResponse.json(
        { error: 'Failed to update settings' },
        { status: 500 }
      )
    }

    // Keep notification_preferences in step: push delivery reads both tables.
    // Only the switch that changed is overwritten, so two quick saves that
    // finish out of order cannot undo each other.
    if (updates.push_notifications !== undefined || updates.email_notifications !== undefined) {
      try {
        await sql`
          CREATE TABLE IF NOT EXISTS notification_preferences (
            user_id TEXT PRIMARY KEY,
            push_enabled BOOLEAN NOT NULL DEFAULT TRUE,
            email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
            updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          )
        `
        await sql`
          INSERT INTO notification_preferences (user_id, push_enabled, email_enabled, updated_at)
          VALUES (
            ${user.id},
            ${updatedSettings.push_notifications ?? true},
            ${updatedSettings.email_notifications ?? true},
            NOW()
          )
          ON CONFLICT (user_id) DO UPDATE SET
            push_enabled = CASE WHEN ${updates.push_notifications !== undefined}
              THEN EXCLUDED.push_enabled ELSE notification_preferences.push_enabled END,
            email_enabled = CASE WHEN ${updates.email_notifications !== undefined}
              THEN EXCLUDED.email_enabled ELSE notification_preferences.email_enabled END,
            updated_at = NOW()
        `
      } catch (error) {
        console.error('Notification preference sync error:', error)
        // Push delivery reads this table too, so a push change is not saved yet.
        if (updates.push_notifications !== undefined) {
          return NextResponse.json({ error: 'Could not save your push setting. Please try again.' }, { status: 500 })
        }
      }
    }
    
    return NextResponse.json({
      success: true,
      settings: updatedSettings,
    })
  } catch (error) {
    console.error('Update wallet settings error:', error)
    const msg = error instanceof Error ? error.message : 'Failed to update settings'
    return NextResponse.json(
      { error: msg },
      { status: 500 }
    )
  }
}
