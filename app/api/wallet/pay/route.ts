import crypto from 'node:crypto'
import { recoverPayment } from '@/lib/payment-recovery'
import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { 
  getWalletBalance, 
  debitWallet, 
  createInvoice,
  getOrCreateWalletSettings,
  getUserMonthlySpending,
  formatCurrency
} from '@/lib/wallet'
import { sendPaymentConfirmation, sendInvoiceEmail, sendBudgetAlert } from '@/lib/wallet-emails'
import { recordWalletPaidGiftCard } from '@/lib/gift-cards'

// POST /api/wallet/pay - Pay for service/booking/gift card using wallet
export async function POST(request: NextRequest) {
  try {
    const user = await getCurrentUser()
    
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }
    
    const body = await request.json()
    if (Object.prototype.hasOwnProperty.call(body, 'recoveryToken')) {
      return recoverPayment(request, { token: body.recoveryToken, paymentMethod: 'wallet' })
    }
    const { amount, description, itemType, paymentType, itemDetails } = body
    const resolvedType = itemType || paymentType || 'service'
    const numericAmount = Number(amount)

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return NextResponse.json({ error: 'Invalid amount' }, { status: 400 })
    }

    if (resolvedType === 'gift_card') {
      if (
        !Number.isInteger(numericAmount) ||
        numericAmount < 100 ||
        numericAmount > 10_000_000
      ) {
        return NextResponse.json(
          { error: 'Gift card amount must be a whole naira figure between 100 and 10,000,000' },
          { status: 400 },
        )
      }
      const rawDetails =
        itemDetails && typeof itemDetails === 'object' ? itemDetails : {}
      const recipientName = String(rawDetails.recipientName || '').trim()
      const recipientEmail = String(rawDetails.recipientEmail || '').trim()
      const deliveryMethod = String(rawDetails.deliveryMethod || 'email').trim()
      if (!recipientName) {
        return NextResponse.json(
          { error: 'Recipient name is required for gift card payments' },
          { status: 400 },
        )
      }
      if (
        deliveryMethod !== 'download' &&
        (!recipientEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail))
      ) {
        return NextResponse.json(
          { error: 'Valid recipient email is required for gift card delivery' },
          { status: 400 },
        )
      }
      if (
        rawDetails.amount !== undefined &&
        Math.round(Number(rawDetails.amount)) !== numericAmount
      ) {
        return NextResponse.json(
          { error: 'Gift card amount mismatch' },
          { status: 400 },
        )
      }
    }
    
    // Check wallet balance
    const balance = Number(await getWalletBalance(user.id)) || 0
    if (balance < numericAmount) {
      return NextResponse.json(
        { 
          error: 'Insufficient wallet balance',
          balance,
          required: numericAmount,
          shortfall: numericAmount - balance,
        },
        { status: 400 }
      )
    }
    
    // Check budget settings
    const settings = await getOrCreateWalletSettings(user.id)
    if (settings.monthly_budget) {
      const monthlySpending = await getUserMonthlySpending(user.id)
      const newTotal = monthlySpending + numericAmount
      
      if (newTotal > settings.monthly_budget) {
        return NextResponse.json(
          { 
            error: 'This payment would exceed your monthly budget',
            budget: settings.monthly_budget,
            currentSpending: monthlySpending,
            paymentAmount: numericAmount,
          },
          { status: 400 }
        )
      }
      
      const threshold = settings.monthly_budget * (settings.budget_alert_threshold / 100)
      if (newTotal >= threshold && settings.email_notifications) {
        try {
          await sendBudgetAlert({
            email: user.email,
            firstName: user.first_name,
            budget: settings.monthly_budget,
            spent: newTotal,
            percentage: Math.round((newTotal / settings.monthly_budget) * 100),
          })
        } catch (err) {
          console.error('[wallet/pay] budget alert email failed:', err)
        }
      }
    }
    
    // Debit wallet atomically with full metadata
    const result = await debitWallet(
      user.id,
      numericAmount,
      description || `Payment for ${resolvedType}`,
      `PAY_${Date.now()}_${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      {
        type: resolvedType,
        ...(itemDetails ? { itemDetails } : {}),
      }
    )
    
    if (!result.success || !result.transaction) {
      return NextResponse.json(
        { error: result.error || 'Payment failed' },
        { status: 400 }
      )
    }
    
    const newBalance = Math.max(0, balance - numericAmount)
    const invoiceItems =
      Array.isArray(itemDetails?.items) && itemDetails.items.length > 0
        ? itemDetails.items
        : [{ description: description || resolvedType, amount: numericAmount, quantity: 1 }]

    // Create invoice (best effort — never fail after money was debited)
    let invoice = null
    try {
      invoice = await createInvoice(
        user.id,
        result.transaction.id,
        numericAmount,
        invoiceItems,
        {
          name: `${user.first_name} ${user.last_name}`.trim(),
          email: user.email,
          payment_method: 'Wallet',
          payment_reference: result.transaction.payment_reference || '',
          item_type: resolvedType,
        }
      )
    } catch (err) {
      console.error('[wallet/pay] invoice creation failed:', err)
    }
    
    // Send confirmation & invoice emails (best effort)
    try {
      await sendPaymentConfirmation({
        email: user.email,
        firstName: user.first_name,
        amount: numericAmount,
        description: description || `Payment for ${resolvedType}`,
        newBalance,
        reference: result.transaction.payment_reference || '',
      })
      
      if (invoice) {
        await sendInvoiceEmail({
          email: user.email,
          firstName: user.first_name,
          invoiceNumber: invoice.invoice_number,
          amount: numericAmount,
          items: invoiceItems,
          paymentMethod: 'Wallet',
          paymentReference: result.transaction.payment_reference || '',
        })
      }
    } catch (err) {
      console.error('[wallet/pay] email failed:', err)
    }
    
    // Persist wallet-paid gift cards server-side immediately so the order
    // is never lost if the browser closes or navigates away before the
    // follow-up client confirmation call runs (idempotent by payment_reference).
    let giftCardRequest = null
    if (resolvedType === 'gift_card') {
      try {
        const rawDetails = itemDetails && typeof itemDetails === 'object' ? itemDetails : {}
        const fullSenderName =
          String(rawDetails.senderName || '').trim() ||
          `${user.first_name || ''} ${user.last_name || ''}`.trim() ||
          'Customer'
        const saved = await recordWalletPaidGiftCard({
          user: {
            id: String(user.id),
            email: user.email,
            first_name: user.first_name,
            last_name: user.last_name,
          },
          transaction: result.transaction,
          itemDetails: {
            amount: numericAmount,
            design: rawDetails.design ? String(rawDetails.design) : undefined,
            designName: rawDetails.designName ? String(rawDetails.designName) : undefined,
            designGradient: rawDetails.designGradient ? String(rawDetails.designGradient) : undefined,
            occasion: rawDetails.occasion ? String(rawDetails.occasion) : undefined,
            font: rawDetails.font ? String(rawDetails.font) : undefined,
            fontName: rawDetails.fontName ? String(rawDetails.fontName) : undefined,
            recipientName: String(rawDetails.recipientName || '').trim() || 'Recipient',
            recipientEmail: rawDetails.recipientEmail ? String(rawDetails.recipientEmail) : undefined,
            recipientPhone: rawDetails.recipientPhone ? String(rawDetails.recipientPhone) : undefined,
            senderName: fullSenderName,
            senderEmail: user.email,
            personalMessage: rawDetails.personalMessage ? String(rawDetails.personalMessage) : undefined,
            deliveryMethod: rawDetails.deliveryMethod ? String(rawDetails.deliveryMethod) : 'email',
            deliveryDate: rawDetails.deliveryDate ? String(rawDetails.deliveryDate) : null,
          },
          invoiceNumber: invoice?.invoice_number ?? null,
        })
        giftCardRequest = saved.request
      } catch (err) {
        console.error('[wallet/pay] gift card persistence failed:', err)
      }
    }

    return NextResponse.json({
      success: true,
      transaction: result.transaction,
      invoice: invoice ? { number: invoice.invoice_number, id: invoice.id } : null,
      giftCardRequest,
      newBalance,
      formattedBalance: formatCurrency(newBalance),
    })
  } catch (error) {
    console.error('Wallet pay error:', error)
    return NextResponse.json(
      { error: 'Payment failed' },
      { status: 500 }
    )
  }
}
