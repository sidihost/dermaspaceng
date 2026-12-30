import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { getUserTransactions, getUserWalletTotals, formatCurrency } from '@/lib/wallet'

// GET /api/wallet/transactions - Get user's transaction history
// `totals=1` adds money in and spent across the whole history, not just this page.
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    const searchParams = request.nextUrl.searchParams
    const limit = parseInt(searchParams.get('limit') || '50', 10)
    const offset = parseInt(searchParams.get('offset') || '0', 10)
    
    const transactions = await getUserTransactions(user.id, limit, offset)
    const totals = searchParams.get('totals') === '1' ? await getUserWalletTotals(user.id) : undefined
    
    // Format transactions for display
    const formattedTransactions = transactions.map(tx => ({
      ...tx,
      // NUMERIC columns arrive as strings — normalise so client math works.
      amount: Number(tx.amount) || 0,
      formattedAmount: formatCurrency(Number(tx.amount) || 0, tx.currency),
      formattedDate: new Date(tx.created_at).toLocaleDateString('en-NG', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    }))
    
    return NextResponse.json({
      success: true,
      transactions: formattedTransactions,
      totals,
    })
  } catch (error) {
    console.error('Get transactions error:', error)
    return NextResponse.json(
      { error: 'Failed to get transactions' },
      { status: 500 }
    )
  }
}
