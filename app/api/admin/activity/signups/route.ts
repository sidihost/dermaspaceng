import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { listRecentSignupJourneyRows } from '@/lib/signup-journey'
import {
  buildSignupJourneys,
  computeSignupJourneyStats,
  filterSignupJourneys,
} from '@/lib/signup-journey-helpers'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
}

/**
 * GET /api/admin/activity/signups
 *
 * Returns grouped user signup journeys (every step reached, where the user
 * stopped, and all validation or server errors encountered).
 *
 * Query params:
 *   ?status=all|completed|error|stopped|in_progress|has_errors
 *   ?step=all|details|gender|terms|verify_email|completed|social
 *   ?q=<name, email, ip, or error message>
 *   ?days=30 (1..90)
 *   ?page=1
 *   ?limit=25 (1..100)
 */
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized' },
        { status: 401, headers: NO_STORE_HEADERS },
      )
    }
    if (user.role !== 'admin') {
      return NextResponse.json(
        { success: false, error: 'Forbidden: Admin access required' },
        { status: 403, headers: NO_STORE_HEADERS },
      )
    }

    const sp = request.nextUrl.searchParams
    const q = (sp.get('q') || '').trim()
    const status = (sp.get('status') || 'all').trim()
    const step = (sp.get('step') || 'all').trim()
    const daysRaw = parseInt(sp.get('days') || '30', 10)
    const days = Number.isFinite(daysRaw) ? Math.min(Math.max(daysRaw, 1), 90) : 30
    const pageRaw = parseInt(sp.get('page') || '1', 10)
    const page = Number.isFinite(pageRaw) && pageRaw > 0 ? pageRaw : 1
    const limitRaw = parseInt(sp.get('limit') || '25', 10)
    const limit = Number.isFinite(limitRaw)
      ? Math.min(Math.max(limitRaw, 1), 100)
      : 25

    const rows = await listRecentSignupJourneyRows(days, 2500)
    const allJourneys = buildSignupJourneys(rows)
    const stats = computeSignupJourneyStats(allJourneys)
    const filtered = filterSignupJourneys(allJourneys, { q, status, step })

    const total = filtered.length
    const totalPages = Math.max(1, Math.ceil(total / limit))
    const safePage = Math.min(page, totalPages)
    const start = (safePage - 1) * limit
    const journeys = filtered.slice(start, start + limit)

    return NextResponse.json(
      {
        success: true,
        journeys,
        stats,
        pagination: {
          page: safePage,
          limit,
          total,
          totalPages,
        },
      },
      { headers: NO_STORE_HEADERS },
    )
  } catch (error) {
    console.error('Get signup activity error:', error)
    return NextResponse.json(
      { success: false, error: 'Failed to fetch signup activity' },
      { status: 500, headers: NO_STORE_HEADERS },
    )
  }
}
