import { NextRequest, NextResponse } from 'next/server'
import { sql } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { recoverPayment } from '@/lib/payment-recovery'

const NO_STORE_HEADERS = { 'Cache-Control': 'private, no-store, max-age=0' }

// GET: Fetch abandoned payment by recovery token
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const token = searchParams.get('token')?.trim()

    if (!token) {
      return NextResponse.json(
        { error: 'Recovery token required' },
        { status: 400, headers: NO_STORE_HEADERS },
      )
    }

    const abandonedPayments = await sql`
      SELECT ap.*, u.first_name
      FROM abandoned_payments ap
      JOIN users u ON ap.user_id = u.id
      WHERE ap.recovery_token = ${token}
        AND ap.recovered = false
        AND ap.expires_at > NOW()
    `

    if (abandonedPayments.length === 0) {
      return NextResponse.json(
        { error: 'Recovery link expired or invalid' },
        { status: 404, headers: NO_STORE_HEADERS },
      )
    }

    const payment = abandonedPayments[0]
    const currentUser = await getCurrentUser()
    if (currentUser && String(currentUser.id) !== String(payment.user_id)) {
      return NextResponse.json(
        { error: 'This recovery link belongs to a different account' },
        { status: 403, headers: NO_STORE_HEADERS },
      )
    }

    return NextResponse.json(
      {
        id: payment.id,
        itemType: payment.payment_type,
        amount: Number(payment.amount),
        currency: payment.currency || 'NGN',
        itemDetails: payment.item_details,
        ...(currentUser && String(currentUser.id) === String(payment.user_id)
          ? { user: { firstName: payment.first_name } }
          : {}),
        expiresAt: payment.expires_at,
      },
      { headers: NO_STORE_HEADERS },
    )
  } catch (error) {
    console.error('Recovery fetch error:', error)
    return NextResponse.json(
      { error: 'Failed to fetch recovery data' },
      { status: 500, headers: NO_STORE_HEADERS },
    )
  }
}

export async function POST(request: NextRequest) {
  return recoverPayment(request)
}
