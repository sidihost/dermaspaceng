import { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'
import { query } from '@/lib/db'
import { getCurrentUser } from '@/lib/auth'
import { getMembershipPlan, type MembershipTierId } from '@/lib/membership-plans'
import ReceiptClient from './receipt-client'

export const metadata: Metadata = {
  title: 'Membership receipt | Dermaspace',
  description: 'Your Dermaspace membership receipt.',
  // Receipts contain personal payment data — keep them out of
  // search engines.
  robots: { index: false, follow: false },
}

/*
 * /membership/receipt/[reference]
 *
 * Printable receipt for a completed membership purchase. We land
 * here in three flows:
 *
 *   1. Direct redirect from /api/membership/verify after a fresh
 *      Paystack payment clears.
 *   2. Reload of a recent receipt (idempotent — the verify route
 *      short-circuits to here when the transaction is already
 *      `completed`).
 *   3. Customer revisits the URL from their confirmation email.
 *
 * Server-side we:
 *   - Authenticate (anyone can&apos;t open someone else&apos;s receipt).
 *   - Resolve the transaction by payment reference.
 *   - Verify it belongs to the signed-in user (or an admin).
 *   - Pull the matching invoice row + the membership snapshot.
 *
 * The actual visual is in ./receipt-client (a client component so
 * we can wire the &quot;Print receipt&quot; button to window.print()).
 */

type TxRow = {
  id: string | number
  user_id: string | number
  amount: string | number
  status: string
  payment_reference: string | null
  paystack_reference: string | null
  description: string | null
  metadata: Record<string, unknown> | null
  created_at: string
}

type UserRow = {
  id: string
  email: string
  first_name: string
  last_name: string
  membership_tier: string | null
  membership_status: string | null
  membership_started_at: string | null
  membership_expires_at: string | null
  membership_funded_amount: string | number | null
  membership_balance: string | number | null
}

type InvoiceRow = {
  invoice_number: string
  amount: string | number
  created_at: string
}

export default async function MembershipReceiptPage({
  params,
  searchParams,
}: {
  params: Promise<{ reference: string }>
  searchParams: Promise<{ already_processed?: string }>
}) {
  const [{ reference }, sp] = await Promise.all([params, searchParams])
  const decoded = decodeURIComponent(reference)

  // STAGE 1 - auth. Bounce to signin with a next= so we come back
  // to the same receipt after login.
  const user = await getCurrentUser()
  if (!user) {
    const next = encodeURIComponent(`/membership/receipt/${reference}`)
    redirect(`/signin?next=${next}`)
  }

  // STAGE 2 - look up the transaction by either of the two
  // reference fields (we set both during subscribe -> Paystack
  // hands us back the same string, but defensive against future
  // refactors).
  const { rows: txRows } = await query<TxRow>(`
    SELECT id, user_id, amount, status, reference AS payment_reference, paystack_reference,
           description, metadata, created_at
    FROM transactions
    WHERE reference = $1
       OR paystack_reference = $1
    ORDER BY created_at DESC
    LIMIT 1
  `, [decoded])
  const tx = txRows[0]
  if (!tx) notFound()

  // STAGE 3 - membership transactions only. Wallet-funding +
  // booking receipts have their own surfaces.
  const meta = (tx.metadata || {}) as Record<string, unknown>
  if (meta.type !== 'membership_subscription') {
    redirect('/dashboard/transactions')
  }

  // STAGE 4 - ownership. Customers see only their own receipts; an
  // admin can open anyone&apos;s. Normalize identifiers because older
  // payment rows can expose numeric IDs while auth uses strings.
  const isOwner = String(tx.user_id) === String(user.id)
  const isTeam = user.role === 'admin' || user.role === 'staff'
  if (!isOwner && !isTeam) notFound()

  // STAGE 5 - hydrate the buyer + invoice for the receipt body.
  const { rows: buyerRows } = await query<UserRow>(`
    SELECT id, email, first_name, last_name,
           membership_tier, membership_status,
           membership_started_at, membership_expires_at,
           COALESCE(membership_funded_amount, 0) AS membership_funded_amount,
           COALESCE(membership_balance, 0)        AS membership_balance
    FROM users
    WHERE id = $1
    LIMIT 1
  `, [tx.user_id])
  const buyer = buyerRows[0]
  if (!buyer) notFound()

  // Invoice may not exist if the verify route hit a transient
  // failure between credit + invoice — the receipt still renders,
  // just without an invoice number.
  const { rows: invoiceRows } = await query<InvoiceRow>(`
    SELECT invoice_number, total AS amount, created_at
    FROM invoices
    WHERE transaction_id = $1
    ORDER BY created_at DESC
    LIMIT 1
  `, [tx.id])
  const invoice = invoiceRows[0] || null

  // STAGE 6 - resolve the plan + the bonus math. We prefer the
  // values stamped on the transaction metadata (they were derived
  // at subscribe time and are immutable), and fall back to a fresh
  // catalog lookup if metadata is missing.
  const planId = (meta.plan_id as MembershipTierId | undefined) || undefined
  const plan = getMembershipPlan(planId)
  const siteWideOnly = plan?.siteWideOnly ?? false
  const planPrice = Number(tx.amount) || (plan?.price ?? 0)
  // Wallet credit only applies to the flagship Platinum spa tier;
  // site tiers earn Glow Points instead and never receive money in
  // their wallet.
  const walletCredit = siteWideOnly
    ? 0
    : Number(meta.wallet_credit ?? 0) || planPrice
  const glowPointsAwarded =
    Number(meta.glow_points ?? 0) || plan?.glowPointsOnSignup || 0
  const validityMonths =
    Number(meta.validity_months ?? 0) || plan?.validityMonths || 12
  // Friendly payment method label — &quot;Wallet&quot; for the wallet-pay
  // flow, &quot;Paystack&quot; otherwise. The wallet flow stamps `paid_with`
  // on the transaction metadata at debit time.
  const paymentMethod =
    meta.paid_with === 'wallet' ? 'Wallet' : 'Paystack'

  return (
    <ReceiptClient
      reference={tx.paystack_reference || tx.payment_reference || decoded}
      txCreatedAt={tx.created_at}
      txStatus={tx.status}
      alreadyProcessed={sp.already_processed === 'true'}
      plan={{
        id: (planId as string) || 'membership',
        name: plan?.name || 'Membership',
        tagline: plan?.tagline || '',
        accent: plan?.accent || '#7B2D8E',
        glowPointsOnSignup: glowPointsAwarded,
        validityMonths,
        siteWideOnly,
      }}
      amounts={{
        planPrice,
        walletCredit,
      }}
      buyer={{
        firstName: buyer.first_name,
        lastName: buyer.last_name,
        email: buyer.email,
        membershipStartedAt: buyer.membership_started_at,
        membershipExpiresAt: buyer.membership_expires_at,
      }}
      paymentMethod={paymentMethod}
      invoiceNumber={invoice?.invoice_number || null}
      isTeamViewer={!isOwner && isTeam}
    />
  )
}
