import {
  createInvoice,
  getOrCreateWalletSettings,
  getUserMonthlySpending,
  type Invoice,
  type Transaction,
} from '@/lib/wallet'
import { sendBudgetAlert, sendInvoiceEmail, sendPaymentConfirmation } from '@/lib/wallet-emails'

type BudgetAlert = { budget: number; spent: number; percentage: number }
type PaymentUser = { id: string | number; email: string; first_name: string; last_name: string }

export async function checkWalletPaymentBudget(userId: string | number, amount: number): Promise<{
  error?: { error: string; budget: number; currentSpending: number; paymentAmount: number }
  alert?: BudgetAlert
}> {
  const settings = await getOrCreateWalletSettings(userId)
  if (!settings.monthly_budget) return {}
  const monthlySpending = await getUserMonthlySpending(userId)
  const newTotal = monthlySpending + amount
  if (newTotal > settings.monthly_budget) {
    return { error: {
      error: 'This payment would exceed your monthly budget',
      budget: settings.monthly_budget,
      currentSpending: monthlySpending,
      paymentAmount: amount,
    } }
  }
  const threshold = settings.monthly_budget * (settings.budget_alert_threshold / 100)
  return newTotal >= threshold && settings.email_notifications && settings.budget_alerts !== false
    ? { alert: { budget: settings.monthly_budget, spent: newTotal, percentage: Math.round((newTotal / settings.monthly_budget) * 100) } }
    : {}
}

/** Best-effort invoice and receipts. Recovery callers invoke this only after
 * winning the atomic claim, never on a replay or a failed debit.
 */
export async function completeWalletPayment({
  user, transaction, amount, description, itemType, itemDetails, newBalance,
  budgetAlert, logPrefix = 'wallet/pay',
}: {
  user: PaymentUser
  transaction: Transaction
  amount: number
  description?: string
  itemType: string
  itemDetails?: Record<string, unknown>
  newBalance: number
  budgetAlert?: BudgetAlert
  logPrefix?: string
}): Promise<Invoice | null> {
  if (budgetAlert) {
    try {
      await sendBudgetAlert({ email: user.email, firstName: user.first_name, ...budgetAlert })
    } catch (error) {
      console.error(`[${logPrefix}] budget alert email failed:`, error)
    }
  }
  const invoiceItems = Array.isArray(itemDetails?.items) && itemDetails.items.length > 0
    ? itemDetails.items
    : [{ description: description || itemType, amount, quantity: 1 }]
  let invoice: Invoice | null = null
  try {
    invoice = await createInvoice(user.id, transaction.id, amount, invoiceItems, {
      name: `${user.first_name} ${user.last_name}`.trim(),
      email: user.email,
      payment_method: 'Wallet',
      payment_reference: transaction.payment_reference || '',
      item_type: itemType,
    })
  } catch (error) {
    console.error(`[${logPrefix}] invoice creation failed:`, error)
  }
  try {
    await sendPaymentConfirmation({
      email: user.email,
      firstName: user.first_name,
      amount,
      description: description || `Payment for ${itemType}`,
      newBalance,
      reference: transaction.payment_reference || '',
    })
    if (invoice) {
      await sendInvoiceEmail({
        email: user.email,
        firstName: user.first_name,
        invoiceNumber: invoice.invoice_number,
        amount,
        items: invoiceItems,
        paymentMethod: 'Wallet',
        paymentReference: transaction.payment_reference || '',
      })
    }
  } catch (error) {
    console.error(`[${logPrefix}] email failed:`, error)
  }
  return invoice
}
