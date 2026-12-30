import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import { sql } from '@/lib/db'
import { decodePageVisitCursor, encodePageVisitCursor, sanitizePageVisit, type PageVisit } from '@/lib/admin-page-visits'

export const dynamic = 'force-dynamic'
const PAGE_SIZE = 50

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    await requireAdmin()
  } catch {
    return NextResponse.json({ error: 'Admin access required' }, { status: 401 })
  }

  let cursor
  try {
    cursor = decodePageVisitCursor(request.nextUrl.searchParams.get('cursor'))
  } catch {
    return NextResponse.json({ error: 'Invalid history cursor' }, { status: 400 })
  }

  try {
    const { userId } = await params
    const users = await sql`
      SELECT id, first_name, last_name FROM users WHERE id = ${userId} LIMIT 1
    `
    if (!users.length) {
      return NextResponse.json({ error: 'Client not found' }, { status: 404 })
    }
    // Keyset pagination: newly tracked visits never shift older loaded pages.
    // Text-cast the bigint id and timestamp to preserve their exact precision.
    const [rows, totals] = await Promise.all([
      cursor ? sql`
        SELECT id::text AS id, path, title, referrer,
          TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at
        FROM page_views
        WHERE user_id = ${userId}
          AND (created_at, id) < (${cursor.at}::timestamptz, ${cursor.id}::bigint)
        ORDER BY page_views.created_at DESC, page_views.id DESC
        LIMIT ${PAGE_SIZE + 1}
      ` : sql`
        SELECT id::text AS id, path, title, referrer,
          TO_CHAR(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS created_at
        FROM page_views
        WHERE user_id = ${userId}
        ORDER BY page_views.created_at DESC, page_views.id DESC
        LIMIT ${PAGE_SIZE + 1}
      `,
      sql`SELECT COUNT(*)::int AS total FROM page_views WHERE user_id = ${userId}`,
    ])
    const visits = (rows as PageVisit[]).slice(0, PAGE_SIZE)
    const last = visits[visits.length - 1]
    return NextResponse.json({
      user: users[0],
      visits: visits.map(sanitizePageVisit),
      total: Number(totals[0]?.total ?? 0),
      nextCursor: rows.length > PAGE_SIZE && last ? encodePageVisitCursor(last) : null,
    }, { headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('Admin page history failed', error)
    return NextResponse.json({ error: 'Could not load page history. Please try again.' }, { status: 500 })
  }
}
