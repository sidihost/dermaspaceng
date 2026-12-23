import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser, getUserById } from '@/lib/auth'
import { 
  getAllTransactions, 
  getTransactionStats,
  formatCurrency 
} from '@/lib/wallet'
import { backfillMissingGiftCardRequestsFromTransactions } from '@/lib/gift-cards'
import { reconcilePendingGiftCardTransactions } from '@/lib/reconcile-payments'

// GET /api/admin/transactions - Get all transactions (staff & admin)
export async function GET(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    if (user.role !== 'admin' && user.role !== 'staff') {
      return NextResponse.json({ error: 'Staff or admin access required' }, { status: 403 })
    }

    await reconcilePendingGiftCardTransactions({ limit: 5 }).catch(() => {})
    await backfillMissingGiftCardRequestsFromTransactions({ limit: 20 }).catch(() => {})
    
    const searchParams = request.nextUrl.searchParams
    const limit = parseInt(searchParams.get('limit') || '50', 10)
    const offset = parseInt(searchParams.get('offset') || '0', 10)
    const status = searchParams.get('status')
    const type = searchParams.get('type')
    const userId = searchParams.get('userId') || undefined
    const startDate = searchParams.get('startDate') || undefined
    const endDate = searchParams.get('endDate') || undefined
    const search = searchParams.get('search') || undefined
    
    const { transactions, total } = await getAllTransactions(
      {
        status: status && status !== 'all' ? status : undefined,
        type: type && type !== 'all' ? type : undefined,
        userId,
        startDate,
        endDate,
        search,
      },
      limit,
      offset
    )
    
    // Get user info for each transaction
    const transactionsWithUser = await Promise.all(
      transactions.map(async (tx) => {
        const txUser = await getUserById(String(tx.user_id))
        const numericAmount = Number(tx.amount) || 0
        return {
          ...tx,
          amount: numericAmount,
          formattedAmount: formatCurrency(numericAmount, tx.currency),
          formattedDate: new Date(tx.created_at).toLocaleDateString('en-NG', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          }),
          user: txUser ? {
            id: txUser.id,
            name: `${txUser.first_name} ${txUser.last_name}`,
            email: txUser.email,
          } : null,
        }
      })
    )
    
    // Get stats
    const stats = await getTransactionStats()
    
    return NextResponse.json({
      success: true,
      transactions: transactionsWithUser,
      total,
      stats: {
        ...stats,
        formattedTotalRevenue: formatCurrency(stats.totalRevenue),
        formattedPendingAmount: formatCurrency(stats.pendingAmount),
        formattedTodayRevenue: formatCurrency(stats.todayRevenue),
      },
      pagination: {
        limit,
        offset,
        hasMore: offset + transactions.length < total,
      },
    })
  } catch (error) {
    console.error('Get admin transactions error:', error)
    return NextResponse.json(
      { error: 'Failed to get transactions' },
      { status: 500 }
    )
  }
}
