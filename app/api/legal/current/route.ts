import { NextResponse } from 'next/server'
import { getCurrentLegalState } from '@/lib/policy-store'

export const dynamic = 'force-dynamic'

export async function GET() {
  const state = await getCurrentLegalState()
  return NextResponse.json(state, {
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  })
}
