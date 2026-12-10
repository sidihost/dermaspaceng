import { NextRequest, NextResponse } from 'next/server'
import { destroyTenantSession } from '@/lib/saas-auth'

// POST /api/saas/logout — end the tenant dashboard session.
export async function POST(request: NextRequest) {
  const response = NextResponse.json(
    { success: true },
    { headers: { 'Cache-Control': 'no-store' } },
  )
  await destroyTenantSession(response, request)
  return response
}
