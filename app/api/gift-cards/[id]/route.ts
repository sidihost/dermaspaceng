import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { sql } from '@/lib/db'
import { getCustomerGiftCard } from '@/lib/customer-gift-card'

export const dynamic = 'force-dynamic'

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const user = await getCurrentUser()
    const { id } = await params
    const result = await getCustomerGiftCard(user, id, sql)
    return NextResponse.json(result.body, { status: result.status, headers: { 'Cache-Control': 'private, no-store' } })
  } catch (error) {
    console.error('Customer gift card lookup failed:', error)
    return NextResponse.json({ error: 'Could not load gift card' }, { status: 500 })
  }
}
