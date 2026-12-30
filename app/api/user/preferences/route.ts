import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { sql } from '@/lib/db'
import { randomUUID } from 'crypto'
import { invalidateUserMe } from '@/lib/redis'
import { parsePgStringArray } from '@/lib/auth-bootstrap-helpers'
import { readPreferencePatch } from '@/lib/customer-preferences'

// Get current user's preferences
export async function GET() {
  try {
    const cookieStore = await cookies()
    const sessionId = cookieStore.get('session_id')?.value

    if (!sessionId) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const sessions = await sql`
      SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW()
    `

    if (sessions.length === 0) {
      return NextResponse.json({ error: 'Session expired' }, { status: 401 })
    }

    const userId = sessions[0].user_id

    const preferences = await sql`
      SELECT skin_type, concerns, preferred_services, preferred_location, notifications, welcome_dismissed, avatar_intro_dismissed
      FROM user_preferences
      WHERE user_id = ${userId}
    `

    if (preferences.length === 0) {
      return NextResponse.json({ preferences: null, welcomeDismissed: false, avatarIntroDismissed: false })
    }

    return NextResponse.json({
      preferences: {
        skinType: preferences[0].skin_type || '',
        concerns: parsePgStringArray(preferences[0].concerns),
        preferredServices: parsePgStringArray(preferences[0].preferred_services),
        preferredLocation: preferences[0].preferred_location || '',
        notifications: preferences[0].notifications ?? true
      },
      welcomeDismissed: preferences[0].welcome_dismissed || false,
      // Whether the user has seen + dismissed the "you can now pick
      // an avatar" intro modal. We persist this server-side so the
      // tour doesn't pop up again on every device / private window —
      // localStorage alone wasn't enough.
      avatarIntroDismissed: preferences[0].avatar_intro_dismissed || false
    })
  } catch (error) {
    console.error('Get preferences error:', error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}

// Save or update user preferences
export async function POST(request: Request) {
  try {
    const cookieStore = await cookies()
    const sessionId = cookieStore.get('session_id')?.value

    if (!sessionId) {
      return NextResponse.json({ error: 'Not authenticated' }, { status: 401 })
    }

    const sessions = await sql`
      SELECT user_id FROM sessions WHERE id = ${sessionId} AND expires_at > NOW()
    `

    if (sessions.length === 0) {
      return NextResponse.json({ error: 'Session expired' }, { status: 401 })
    }

    const userId = sessions[0].user_id
    const body = await request.json().catch(() => null)
    const patch = readPreferencePatch(body)
    if (!patch || (body.notifications !== undefined && typeof body.notifications !== 'boolean')) {
      return NextResponse.json({ error: 'Those preferences could not be read' }, { status: 400 })
    }
    const { notifications, skipped, avatarIntroDismissed } = body

    // Lightweight write path — only setting the avatar-intro flag.
    // Used by the dashboard's first-visit tour modal so we don't
    // accidentally clobber the user's other preferences when all we
    // really want to record is "they've seen the avatar nudge".
    if (avatarIntroDismissed === true) {
      const prefId = randomUUID()
      await sql`
        INSERT INTO user_preferences (id, user_id, notifications, avatar_intro_dismissed)
        VALUES (${prefId}, ${userId}, true, true)
        ON CONFLICT (user_id) DO UPDATE SET
          avatar_intro_dismissed = true,
          updated_at = NOW()
      `
      // /api/auth/me caches user_preferences via a LEFT JOIN, so we
      // need to bust the cache here too — otherwise the dashboard
      // tour modal would keep popping up for 60s after dismissal.
      await invalidateUserMe(userId).catch(() => {})
      return NextResponse.json({ success: true })
    }

    if (skipped) {
      // User skipped preferences - save welcome_dismissed flag
      const prefId = randomUUID()
      await sql`
        INSERT INTO user_preferences (id, user_id, notifications, welcome_dismissed)
        VALUES (${prefId}, ${userId}, true, true)
        ON CONFLICT (user_id) DO UPDATE SET
          welcome_dismissed = true,
          updated_at = NOW()
      `
    } else {
      // Only the answers that were sent are written. The rest keep their
      // stored value, so an old tab or Derma AI saving one answer cannot
      // wipe the others (or the notification switch).
      const has = {
        skinType: patch.skinType !== undefined,
        concerns: patch.concerns !== undefined,
        services: patch.preferredServices !== undefined,
        location: patch.preferredLocation !== undefined,
        notifications: notifications !== undefined,
      }
      await sql`
        INSERT INTO user_preferences (id, user_id, skin_type, concerns, preferred_services, preferred_location, notifications, welcome_dismissed)
        VALUES (
          ${randomUUID()},
          ${userId},
          ${patch.skinType || null},
          ${patch.concerns ?? []},
          ${patch.preferredServices ?? []},
          ${patch.preferredLocation || null},
          ${notifications ?? true},
          true
        )
        ON CONFLICT (user_id) DO UPDATE SET
          skin_type = CASE WHEN ${has.skinType}::boolean THEN EXCLUDED.skin_type ELSE user_preferences.skin_type END,
          concerns = CASE WHEN ${has.concerns}::boolean THEN EXCLUDED.concerns ELSE user_preferences.concerns END,
          preferred_services = CASE WHEN ${has.services}::boolean THEN EXCLUDED.preferred_services ELSE user_preferences.preferred_services END,
          preferred_location = CASE WHEN ${has.location}::boolean THEN EXCLUDED.preferred_location ELSE user_preferences.preferred_location END,
          notifications = CASE WHEN ${has.notifications}::boolean THEN EXCLUDED.notifications ELSE user_preferences.notifications END,
          welcome_dismissed = true,
          updated_at = NOW()
      `
    }

    // Bust the /api/auth/me cache — both the `welcomeDismissed` and
    // the full preferences blob are served from there, so a stale
    // hit would re-show the welcome modal or the old skin-type chip
    // immediately after a successful save.
    await invalidateUserMe(userId).catch(() => {})

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('Save preferences error:', error)
    return NextResponse.json({ error: 'Server error' }, { status: 500 })
  }
}
