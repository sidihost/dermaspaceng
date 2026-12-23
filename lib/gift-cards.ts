import { query } from './db'
import { getUserById } from './auth'
import {
  createInvoice,
  deleteAbandonedPayment,
  type Transaction,
} from './wallet'
import {
  sendGiftCardPaymentReceipt,
  sendGiftCardRequestToAdmin,
  sendGiftCardToRecipient,
} from './email'
import { sendInvoiceEmail } from './wallet-emails'

export interface GiftCardDetailsInput {
  amount: number
  design?: string
  designName?: string
  designGradient?: string
  occasion?: string
  font?: string
  fontName?: string
  recipientName: string
  recipientEmail?: string
  recipientPhone?: string
  senderName?: string
  senderEmail?: string
  personalMessage?: string
  deliveryMethod?: string
  deliveryDate?: string | null
}

export interface GiftCardRequestRecord {
  id: number
  user_id: string | null
  amount: number
  design: string | null
  design_name: string | null
  design_gradient: string | null
  occasion: string | null
  font: string | null
  font_name: string | null
  recipient_name: string
  recipient_email: string | null
  recipient_phone: string | null
  sender_name: string | null
  sender_email: string | null
  personal_message: string | null
  delivery_method: string | null
  delivery_date: string | null
  status: string
  payment_reference: string | null
  payment_method: string | null
  payment_status: string | null
  invoice_number: string | null
  recipient_notified_at?: string | null
  created_at: string
  updated_at: string
}

let schemaReadyPromise: Promise<void> | null = null

/**
 * Ensures `gift_card_requests` and payment-tracking columns exist in
 * live databases where SQL migrations haven't been re-run yet.
 */
export async function ensureGiftCardSchema(): Promise<void> {
  if (!process.env.DATABASE_URL) return
  if (schemaReadyPromise) return schemaReadyPromise

  schemaReadyPromise = (async () => {
    try {
      await query(`
        CREATE TABLE IF NOT EXISTS gift_card_requests (
          id SERIAL PRIMARY KEY,
          user_id TEXT,
          amount INTEGER NOT NULL,
          design VARCHAR(50),
          design_name VARCHAR(100),
          design_gradient VARCHAR(100),
          occasion VARCHAR(50),
          font VARCHAR(50),
          font_name VARCHAR(100),
          recipient_name VARCHAR(255) NOT NULL,
          recipient_email VARCHAR(255),
          recipient_phone VARCHAR(50),
          sender_name VARCHAR(255),
          sender_email VARCHAR(255),
          personal_message TEXT,
          delivery_method VARCHAR(50) DEFAULT 'email',
          delivery_date DATE,
          status VARCHAR(50) DEFAULT 'pending',
          assigned_to TEXT,
          notes TEXT,
          created_at TIMESTAMP DEFAULT NOW(),
          updated_at TIMESTAMP DEFAULT NOW()
        )
      `)
      const alterStatements = [
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'pending'`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS assigned_to TEXT`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS notes TEXT`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT NOW()`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS user_id TEXT`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(120)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS payment_status VARCHAR(50) DEFAULT 'unpaid'`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(100)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS recipient_notified_at TIMESTAMP`,
        // ---- Legacy schema repair ------------------------------------------
        // Older databases were built from scripts/full-migration.sql, whose
        // gift_card_requests table has `id VARCHAR(36) PRIMARY KEY` with NO
        // default, NOT NULL sender/recipient email columns, and none of the
        // design/occasion/font/delivery columns. CREATE TABLE IF NOT EXISTS
        // above is a no-op on that table, so every INSERT from
        // upsertGiftCardRequest failed (null id / missing column). The
        // Paystack finaliser swallows that error after marking the payment
        // completed, so paid gift cards never reached the admin list.
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS design VARCHAR(50)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS design_name VARCHAR(100)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS design_gradient VARCHAR(100)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS occasion VARCHAR(50)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS font VARCHAR(50)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS font_name VARCHAR(100)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS recipient_name VARCHAR(255)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS recipient_email VARCHAR(255)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS recipient_phone VARCHAR(50)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS sender_name VARCHAR(255)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS sender_email VARCHAR(255)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS personal_message TEXT`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS delivery_method VARCHAR(50) DEFAULT 'email'`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS delivery_date DATE`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS created_at TIMESTAMP DEFAULT NOW()`,
        `ALTER TABLE gift_card_requests ALTER COLUMN sender_name DROP NOT NULL`,
        `ALTER TABLE gift_card_requests ALTER COLUMN sender_email DROP NOT NULL`,
        `ALTER TABLE gift_card_requests ALTER COLUMN recipient_email DROP NOT NULL`,
        // Give `id` an auto-increment default when it has none. Integer ids
        // get a plain sequence; legacy VARCHAR ids get the sequence as text
        // (numeric strings, so Number(row.id) keeps working in the admin).
        `DO $
        DECLARE
          col_type text;
          col_default text;
          max_numeric bigint;
        BEGIN
          SELECT data_type, column_default INTO col_type, col_default
            FROM information_schema.columns
           WHERE table_schema = current_schema()
             AND table_name = 'gift_card_requests'
             AND column_name = 'id';
          IF col_type IS NULL OR col_default IS NOT NULL THEN
            RETURN;
          END IF;
          CREATE SEQUENCE IF NOT EXISTS gift_card_requests_id_seq;
          IF col_type IN ('integer', 'bigint', 'smallint') THEN
            EXECUTE 'SELECT COALESCE(MAX(id), 0) FROM gift_card_requests' INTO max_numeric;
            PERFORM setval('gift_card_requests_id_seq', max_numeric + 1, false);
            ALTER TABLE gift_card_requests ALTER COLUMN id SET DEFAULT nextval('gift_card_requests_id_seq');
          ELSE
            EXECUTE 'SELECT COALESCE(MAX(id::bigint), 0) FROM gift_card_requests WHERE id ~ ''^[0-9]{1,18}        `CREATE UNIQUE INDEX IF NOT EXISTS idx_gift_card_requests_payment_ref ON gift_card_requests(payment_reference) WHERE payment_reference IS NOT NULL`,
      ]
      for (const stmt of alterStatements) {
        try {
          await query(stmt)
        } catch (stmtErr) {
          console.warn('[ensureGiftCardSchema] non-fatal schema step skipped:', stmt, stmtErr)
        }
      }
    } catch (err) {
      schemaReadyPromise = null
      throw err
    }
  })()

  return schemaReadyPromise
}

export function normalizeDeliveryDate(value?: string | null): string | null {
  if (!value || typeof value !== 'string') return null
  const trimmed = value.trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null
}

export function isImmediateEmailDelivery(
  deliveryMethod?: string | null,
  deliveryDate?: string | null,
): boolean {
  if ((deliveryMethod || '').trim().toLowerCase() === 'download') {
    return false
  }
  const normalized = normalizeDeliveryDate(deliveryDate)
  if (!normalized) return true
  const today = new Date().toISOString().slice(0, 10)
  return normalized <= today
}

export async function deliverGiftCardToRecipient(
  requestId: number,
  opts: { force?: boolean } = {},
): Promise<{ sent: boolean; record: GiftCardRequestRecord | null }> {
  await ensureGiftCardSchema()

  let row: GiftCardRequestRecord | null = null
  const wasClaimed = !opts.force

  if (opts.force) {
    const res = await query<GiftCardRequestRecord>(
      `SELECT * FROM gift_card_requests WHERE id = $1 LIMIT 1`,
      [requestId],
    )
    row = res.rows[0] ?? null
  } else {
    const claim = await query<GiftCardRequestRecord>(
      `UPDATE gift_card_requests
          SET recipient_notified_at = NOW(),
              updated_at = NOW()
        WHERE id = $1
          AND recipient_notified_at IS NULL
          AND recipient_email IS NOT NULL
          AND TRIM(recipient_email) <> ''
        RETURNING *`,
      [requestId],
    )
    row = claim.rows[0] ?? null
  }

  if (!row || !row.recipient_email || !row.recipient_email.includes('@')) {
    return { sent: false, record: row }
  }

  let sent = false
  try {
    sent = await sendGiftCardToRecipient({
      recipientEmail: row.recipient_email,
      recipientName: row.recipient_name,
      senderName: row.sender_name || 'Someone Special',
      amount: Number(row.amount) || 0,
      occasion: row.occasion,
      designId: row.design,
      designName: row.design_name,
      fontName: row.font_name || row.font,
      personalMessage: row.personal_message,
      giftCardRef: row.payment_reference || row.invoice_number || `GC-${row.id}`,
    })
  } catch (err) {
    console.error('[deliverGiftCardToRecipient] send error:', err)
    sent = false
  }

  if (sent) {
    if (opts.force) {
      const updated = await query<GiftCardRequestRecord>(
        `UPDATE gift_card_requests
            SET recipient_notified_at = NOW(),
                updated_at = NOW()
          WHERE id = $1
          RETURNING *`,
        [requestId],
      )
      row = updated.rows[0] ?? row
    }
    return { sent: true, record: row }
  }

  if (wasClaimed) {
    await query(
      `UPDATE gift_card_requests
          SET recipient_notified_at = NULL
        WHERE id = $1`,
      [requestId],
    ).catch(() => {})
  }

  return { sent: false, record: row }
}

export async function upsertGiftCardRequest(opts: {
  userId: string
  details: GiftCardDetailsInput
  status?: 'pending' | 'processing' | 'approved' | 'rejected' | 'completed'
  paymentReference?: string | null
  paymentMethod?: string | null
  paymentStatus?: 'unpaid' | 'paid'
  invoiceNumber?: string | null
}): Promise<{ request: GiftCardRequestRecord | null; created: boolean }> {
  await ensureGiftCardSchema()

  const {
    userId,
    details,
    status = 'pending',
    paymentReference = null,
    paymentMethod = null,
    paymentStatus = 'unpaid',
    invoiceNumber = null,
  } = opts

  const amountInt = Math.max(1, Math.round(Number(details.amount) || 0))
  const cleanDeliveryDate = normalizeDeliveryDate(details.deliveryDate)

  if (paymentReference) {
    const inserted = await query<GiftCardRequestRecord>(
      `INSERT INTO gift_card_requests (
        user_id, amount, design, design_name, design_gradient, occasion,
        font, font_name, recipient_name, recipient_email, recipient_phone,
        sender_name, sender_email, personal_message, delivery_method,
        delivery_date, status, payment_reference, payment_method,
        payment_status, invoice_number
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11,
        $12, $13, $14, $15,
        $16, $17, $18, $19,
        $20, $21
      )
      ON CONFLICT (payment_reference) WHERE payment_reference IS NOT NULL DO NOTHING
      RETURNING *`,
      [
        userId,
        amountInt,
        details.design || null,
        details.designName || null,
        details.designGradient || null,
        details.occasion || null,
        details.font || null,
        details.fontName || null,
        details.recipientName,
        details.recipientEmail || null,
        details.recipientPhone || null,
        details.senderName || null,
        details.senderEmail || null,
        details.personalMessage || null,
        details.deliveryMethod || 'email',
        cleanDeliveryDate,
        status,
        paymentReference,
        paymentMethod,
        paymentStatus,
        invoiceNumber,
      ],
    )

    if (inserted.rows[0]) {
      return { request: inserted.rows[0], created: true }
    }

    const existing = await query<GiftCardRequestRecord>(
      `SELECT * FROM gift_card_requests WHERE payment_reference = $1 LIMIT 1`,
      [paymentReference],
    )
    return { request: existing.rows[0] ?? null, created: false }
  }

  const inserted = await query<GiftCardRequestRecord>(
    `INSERT INTO gift_card_requests (
      user_id, amount, design, design_name, design_gradient, occasion,
      font, font_name, recipient_name, recipient_email, recipient_phone,
      sender_name, sender_email, personal_message, delivery_method,
      delivery_date, status, payment_method, payment_status, invoice_number
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10, $11,
      $12, $13, $14, $15,
      $16, $17, $18, $19, $20
    )
    RETURNING *`,
    [
      userId,
      amountInt,
      details.design || null,
      details.designName || null,
      details.designGradient || null,
      details.occasion || null,
      details.font || null,
      details.fontName || null,
      details.recipientName,
      details.recipientEmail || null,
      details.recipientPhone || null,
      details.senderName || null,
      details.senderEmail || null,
      details.personalMessage || null,
      details.deliveryMethod || 'email',
      cleanDeliveryDate,
      status,
      paymentMethod,
      paymentStatus,
      invoiceNumber,
    ],
  )

  return { request: inserted.rows[0] ?? null, created: true }
}

/**
 * Idempotently finalises a Paystack/card gift card checkout:
 *   1. Atomically claims the pending transaction row (status <> 'completed').
 *   2. Creates the paid invoice.
 *   3. Persists the paid gift_card_requests row.
 *   4. Sends receipt, invoice, admin order alert, and in-app notification.
 *   5. Cleans up any abandoned_payments record.
 */
export async function finalizeGiftCardPaystackPayment({
  transaction,
  paystackReference,
  amount,
  customerEmail,
  channelLabel = 'Paystack',
}: {
  transaction: Transaction
  paystackReference?: string
  amount?: number
  customerEmail?: string
  channelLabel?: string
}): Promise<{
  finalized: boolean
  alreadyProcessed: boolean
  transaction: Transaction
  invoiceNumber?: string | null
  giftCardRequest?: GiftCardRequestRecord | null
}> {
  const claim = await query<Transaction>(
    `UPDATE transactions
        SET status = 'completed',
            paystack_reference = COALESCE(paystack_reference, $2),
            updated_at = NOW()
      WHERE id = $1
        AND status <> 'completed'
     RETURNING *, reference AS payment_reference`,
    [transaction.id, paystackReference || null],
  )

  if (claim.rows.length === 0) {
    return {
      finalized: false,
      alreadyProcessed: true,
      transaction,
    }
  }

  const claimedTx = claim.rows[0]
  const paymentReference =
    claimedTx.payment_reference || paystackReference || String(claimedTx.id)
  const finalAmount = Math.round(Number(amount ?? claimedTx.amount) || 0)

  const meta = (claimedTx.metadata || {}) as {
    itemDetails?: Record<string, unknown>
  }
  const rawDetails = meta.itemDetails || {}

  const user = await getUserById(String(claimedTx.user_id))
  const fullSenderName =
    String(rawDetails.senderName || '').trim() ||
    (user ? `${user.first_name || ''} ${user.last_name || ''}`.trim() : '') ||
    'Customer'
  const senderEmail = user?.email || customerEmail || ''
  const recipientName = String(rawDetails.recipientName || 'Recipient')
  const occasion = String(rawDetails.occasion || 'Gift Card')
  const designName = String(rawDetails.designName || rawDetails.design || 'Custom Design')

  // 1. Create invoice (best effort)
  let invoiceNumber: string | null = null
  try {
    const invoice = await createInvoice(
      claimedTx.user_id,
      claimedTx.id,
      finalAmount,
      [
        {
          description: `Gift Card for ${recipientName} (${occasion})`,
          amount: finalAmount,
          quantity: 1,
        },
      ],
      {
        name: fullSenderName,
        email: senderEmail,
        payment_method: channelLabel,
        payment_reference: paymentReference,
        item_type: 'gift_card',
      },
    )
    invoiceNumber = invoice?.invoice_number ?? null
  } catch (err) {
    console.error('[finalizeGiftCardPaystackPayment] invoice failed:', err)
  }

  // 2. Persist gift card request row (idempotent by payment_reference)
  let giftCardRequest: GiftCardRequestRecord | null = null
  try {
    const details: GiftCardDetailsInput = {
      amount: finalAmount,
      design: rawDetails.design ? String(rawDetails.design) : undefined,
      designName,
      designGradient: rawDetails.designGradient ? String(rawDetails.designGradient) : undefined,
      occasion,
      font: rawDetails.font ? String(rawDetails.font) : undefined,
      fontName: rawDetails.fontName ? String(rawDetails.fontName) : undefined,
      recipientName,
      recipientEmail: rawDetails.recipientEmail ? String(rawDetails.recipientEmail) : undefined,
      recipientPhone: rawDetails.recipientPhone ? String(rawDetails.recipientPhone) : undefined,
      senderName: fullSenderName,
      senderEmail,
      personalMessage: rawDetails.personalMessage ? String(rawDetails.personalMessage) : undefined,
      deliveryMethod: rawDetails.deliveryMethod ? String(rawDetails.deliveryMethod) : 'email',
      deliveryDate: rawDetails.deliveryDate ? String(rawDetails.deliveryDate) : null,
    }

    const upserted = await upsertGiftCardRequest({
      userId: String(claimedTx.user_id),
      details,
      status: 'processing',
      paymentReference,
      paymentMethod: claimedTx.payment_method || 'paystack',
      paymentStatus: 'paid',
      invoiceNumber,
    })
    giftCardRequest = upserted.request
  } catch (err) {
    console.error('[finalizeGiftCardPaystackPayment] upsert gift card failed:', err)
  }

  // 3. Emails (best effort)
  const paymentDate = new Date().toLocaleDateString('en-NG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  try {
    if (senderEmail) {
      await sendGiftCardPaymentReceipt({
        userEmail: senderEmail,
        userName: fullSenderName,
        amount: finalAmount,
        recipientName,
        occasion,
        designName,
        transactionRef: paymentReference,
        paymentDate,
      })

      if (invoiceNumber) {
        await sendInvoiceEmail({
          email: senderEmail,
          firstName: user?.first_name || fullSenderName,
          invoiceNumber,
          amount: finalAmount,
          items: [
            {
              description: `Gift Card for ${recipientName} (${occasion})`,
              amount: finalAmount,
              quantity: 1,
            },
          ],
          paymentMethod: channelLabel,
          paymentReference,
        })
      }
    }

    await sendGiftCardRequestToAdmin({
      amount: finalAmount,
      design: String(rawDetails.design || ''),
      designName,
      designGradient: rawDetails.designGradient ? String(rawDetails.designGradient) : undefined,
      occasion,
      font: String(rawDetails.font || ''),
      fontName: rawDetails.fontName ? String(rawDetails.fontName) : undefined,
      recipientName,
      recipientEmail: String(rawDetails.recipientEmail || ''),
      recipientPhone: String(rawDetails.recipientPhone || ''),
      senderName: fullSenderName,
      senderEmail,
      personalMessage: String(rawDetails.personalMessage || ''),
      deliveryMethod: String(rawDetails.deliveryMethod || 'email'),
      deliveryDate: normalizeDeliveryDate(
        rawDetails.deliveryDate ? String(rawDetails.deliveryDate) : null,
      ) || '',
      isPaid: true,
      paymentMethod: channelLabel,
      paymentReference,
    })

    if (
      giftCardRequest?.id &&
      isImmediateEmailDelivery(
        giftCardRequest.delivery_method,
        giftCardRequest.delivery_date,
      )
    ) {
      const delivery = await deliverGiftCardToRecipient(giftCardRequest.id)
      if (delivery.record) {
        giftCardRequest = delivery.record
      }
    }
  } catch (err) {
    console.error('[finalizeGiftCardPaystackPayment] emails failed:', err)
  }

  // 4. In-app notification
  try {
    const { notifyUser } = await import('./notifications')
    await notifyUser({
      userId: String(claimedTx.user_id),
      title: 'Gift card order confirmed',
      message: `Your ₦${finalAmount.toLocaleString('en-NG')} gift card for ${recipientName} is confirmed and being prepared.`,
      type: 'status_update',
      referenceType: 'transaction',
      referenceId: paymentReference,
      actionUrl: `/dashboard/transactions/${encodeURIComponent(paymentReference)}`,
      priority: 'normal',
    })
  } catch (err) {
    console.error('[finalizeGiftCardPaystackPayment] notify failed:', err)
  }

  // 5. Cleanup abandoned_payments
  try {
    const abandoned = await query<{ id: number }>(
      `SELECT id FROM abandoned_payments
        WHERE user_id = $1 AND payment_type = 'gift_card'
        ORDER BY created_at DESC LIMIT 1`,
      [claimedTx.user_id],
    )
    if (abandoned.rows[0]) {
      await deleteAbandonedPayment(abandoned.rows[0].id)
    }
  } catch (err) {
    console.error('[finalizeGiftCardPaystackPayment] abandoned cleanup failed:', err)
  }

  return {
    finalized: true,
    alreadyProcessed: false,
    transaction: claimedTx,
    invoiceNumber,
    giftCardRequest,
  }
}

/**
 * Records a gift card request paid directly from the customer's wallet
 * (after /api/wallet/pay debited their balance). Idempotent by
 * payment_reference so double-submits never send duplicate emails or rows.
 */
export async function recordWalletPaidGiftCard({
  user,
  transaction,
  itemDetails,
  invoiceNumber,
}: {
  user: { id: string; email: string; first_name?: string; last_name?: string }
  transaction: Transaction
  itemDetails: GiftCardDetailsInput
  invoiceNumber?: string | null
}): Promise<{ request: GiftCardRequestRecord | null; created: boolean }> {
  const paymentReference =
    transaction.payment_reference ||
    (transaction as { reference?: string }).reference ||
    String(transaction.id)

  const fullSenderName =
    itemDetails.senderName?.trim() ||
    `${user.first_name || ''} ${user.last_name || ''}`.trim() ||
    'Customer'

  const { request, created } = await upsertGiftCardRequest({
    userId: String(user.id),
    details: {
      ...itemDetails,
      senderName: fullSenderName,
      senderEmail: user.email,
    },
    status: 'processing',
    paymentReference,
    paymentMethod: 'wallet',
    paymentStatus: 'paid',
    invoiceNumber: invoiceNumber || null,
  })

  if (created) {
    const paymentDate = new Date().toLocaleDateString('en-NG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })

    try {
      await sendGiftCardPaymentReceipt({
        userEmail: user.email,
        userName: fullSenderName,
        amount: Math.round(Number(itemDetails.amount) || Number(transaction.amount) || 0),
        recipientName: itemDetails.recipientName,
        occasion: itemDetails.occasion || 'Special Occasion',
        designName: itemDetails.designName || itemDetails.design || 'Custom Design',
        transactionRef: paymentReference,
        paymentDate,
      })

      await sendGiftCardRequestToAdmin({
        amount: Math.round(Number(itemDetails.amount) || Number(transaction.amount) || 0),
        design: itemDetails.design || '',
        designName: itemDetails.designName,
        designGradient: itemDetails.designGradient,
        occasion: itemDetails.occasion || 'Special Occasion',
        font: itemDetails.font || '',
        fontName: itemDetails.fontName,
        recipientName: itemDetails.recipientName,
        recipientEmail: itemDetails.recipientEmail || '',
        recipientPhone: itemDetails.recipientPhone || '',
        senderName: fullSenderName,
        senderEmail: user.email,
        personalMessage: itemDetails.personalMessage || '',
        deliveryMethod: itemDetails.deliveryMethod || 'email',
        deliveryDate: normalizeDeliveryDate(itemDetails.deliveryDate) || '',
        isPaid: true,
        paymentMethod: 'Wallet',
        paymentReference,
      })

      if (
        request?.id &&
        isImmediateEmailDelivery(request.delivery_method, request.delivery_date)
      ) {
        await deliverGiftCardToRecipient(request.id)
      }
    } catch (err) {
      console.error('[recordWalletPaidGiftCard] email failed:', err)
    }

    try {
      const { notifyUser } = await import('./notifications')
      await notifyUser({
        userId: String(user.id),
        title: 'Gift card order confirmed',
        message: `Your ₦${Number(itemDetails.amount || transaction.amount).toLocaleString('en-NG')} gift card for ${itemDetails.recipientName} has been paid from your wallet.`,
        type: 'status_update',
        referenceType: 'transaction',
        referenceId: paymentReference,
        actionUrl: `/dashboard/transactions/${encodeURIComponent(paymentReference)}`,
        priority: 'normal',
      })
    } catch (err) {
      console.error('[recordWalletPaidGiftCard] notify failed:', err)
    }
  }

  return { request, created }
}
''
              INTO max_numeric;
            PERFORM setval('gift_card_requests_id_seq', max_numeric + 1, false);
            ALTER TABLE gift_card_requests ALTER COLUMN id SET DEFAULT nextval('gift_card_requests_id_seq')::text;
          END IF;
        END $`,
        `CREATE UNIQUE INDEX IF NOT EXISTS idx_gift_card_requests_payment_ref ON gift_card_requests(payment_reference) WHERE payment_reference IS NOT NULL`,
      ]
      for (const stmt of alterStatements) {
        try {
          await query(stmt)
        } catch (stmtErr) {
          console.warn('[ensureGiftCardSchema] non-fatal schema step skipped:', stmt, stmtErr)
        }
      }
    } catch (err) {
      schemaReadyPromise = null
      throw err
    }
  })()

  return schemaReadyPromise
}

export function normalizeDeliveryDate(value?: string | null): string | null {
  if (!value || typeof value !== 'string') return null
  const trimmed = value.trim()
  return /^\d{4}-\d{2}-\d{2}$/.test(trimmed) ? trimmed : null
}

export function isImmediateEmailDelivery(
  deliveryMethod?: string | null,
  deliveryDate?: string | null,
): boolean {
  if ((deliveryMethod || '').trim().toLowerCase() === 'download') {
    return false
  }
  const normalized = normalizeDeliveryDate(deliveryDate)
  if (!normalized) return true
  const today = new Date().toISOString().slice(0, 10)
  return normalized <= today
}

export async function deliverGiftCardToRecipient(
  requestId: number,
  opts: { force?: boolean } = {},
): Promise<{ sent: boolean; record: GiftCardRequestRecord | null }> {
  await ensureGiftCardSchema()

  let row: GiftCardRequestRecord | null = null
  const wasClaimed = !opts.force

  if (opts.force) {
    const res = await query<GiftCardRequestRecord>(
      `SELECT * FROM gift_card_requests WHERE id = $1 LIMIT 1`,
      [requestId],
    )
    row = res.rows[0] ?? null
  } else {
    const claim = await query<GiftCardRequestRecord>(
      `UPDATE gift_card_requests
          SET recipient_notified_at = NOW(),
              updated_at = NOW()
        WHERE id = $1
          AND recipient_notified_at IS NULL
          AND recipient_email IS NOT NULL
          AND TRIM(recipient_email) <> ''
        RETURNING *`,
      [requestId],
    )
    row = claim.rows[0] ?? null
  }

  if (!row || !row.recipient_email || !row.recipient_email.includes('@')) {
    return { sent: false, record: row }
  }

  let sent = false
  try {
    sent = await sendGiftCardToRecipient({
      recipientEmail: row.recipient_email,
      recipientName: row.recipient_name,
      senderName: row.sender_name || 'Someone Special',
      amount: Number(row.amount) || 0,
      occasion: row.occasion,
      designId: row.design,
      designName: row.design_name,
      fontName: row.font_name || row.font,
      personalMessage: row.personal_message,
      giftCardRef: row.payment_reference || row.invoice_number || `GC-${row.id}`,
    })
  } catch (err) {
    console.error('[deliverGiftCardToRecipient] send error:', err)
    sent = false
  }

  if (sent) {
    if (opts.force) {
      const updated = await query<GiftCardRequestRecord>(
        `UPDATE gift_card_requests
            SET recipient_notified_at = NOW(),
                updated_at = NOW()
          WHERE id = $1
          RETURNING *`,
        [requestId],
      )
      row = updated.rows[0] ?? row
    }
    return { sent: true, record: row }
  }

  if (wasClaimed) {
    await query(
      `UPDATE gift_card_requests
          SET recipient_notified_at = NULL
        WHERE id = $1`,
      [requestId],
    ).catch(() => {})
  }

  return { sent: false, record: row }
}

export async function upsertGiftCardRequest(opts: {
  userId: string
  details: GiftCardDetailsInput
  status?: 'pending' | 'processing' | 'approved' | 'rejected' | 'completed'
  paymentReference?: string | null
  paymentMethod?: string | null
  paymentStatus?: 'unpaid' | 'paid'
  invoiceNumber?: string | null
}): Promise<{ request: GiftCardRequestRecord | null; created: boolean }> {
  await ensureGiftCardSchema()

  const {
    userId,
    details,
    status = 'pending',
    paymentReference = null,
    paymentMethod = null,
    paymentStatus = 'unpaid',
    invoiceNumber = null,
  } = opts

  const amountInt = Math.max(1, Math.round(Number(details.amount) || 0))
  const cleanDeliveryDate = normalizeDeliveryDate(details.deliveryDate)

  if (paymentReference) {
    const inserted = await query<GiftCardRequestRecord>(
      `INSERT INTO gift_card_requests (
        user_id, amount, design, design_name, design_gradient, occasion,
        font, font_name, recipient_name, recipient_email, recipient_phone,
        sender_name, sender_email, personal_message, delivery_method,
        delivery_date, status, payment_reference, payment_method,
        payment_status, invoice_number
      ) VALUES (
        $1, $2, $3, $4, $5, $6,
        $7, $8, $9, $10, $11,
        $12, $13, $14, $15,
        $16, $17, $18, $19,
        $20, $21
      )
      ON CONFLICT (payment_reference) WHERE payment_reference IS NOT NULL DO NOTHING
      RETURNING *`,
      [
        userId,
        amountInt,
        details.design || null,
        details.designName || null,
        details.designGradient || null,
        details.occasion || null,
        details.font || null,
        details.fontName || null,
        details.recipientName,
        details.recipientEmail || null,
        details.recipientPhone || null,
        details.senderName || null,
        details.senderEmail || null,
        details.personalMessage || null,
        details.deliveryMethod || 'email',
        cleanDeliveryDate,
        status,
        paymentReference,
        paymentMethod,
        paymentStatus,
        invoiceNumber,
      ],
    )

    if (inserted.rows[0]) {
      return { request: inserted.rows[0], created: true }
    }

    const existing = await query<GiftCardRequestRecord>(
      `SELECT * FROM gift_card_requests WHERE payment_reference = $1 LIMIT 1`,
      [paymentReference],
    )
    return { request: existing.rows[0] ?? null, created: false }
  }

  const inserted = await query<GiftCardRequestRecord>(
    `INSERT INTO gift_card_requests (
      user_id, amount, design, design_name, design_gradient, occasion,
      font, font_name, recipient_name, recipient_email, recipient_phone,
      sender_name, sender_email, personal_message, delivery_method,
      delivery_date, status, payment_method, payment_status, invoice_number
    ) VALUES (
      $1, $2, $3, $4, $5, $6,
      $7, $8, $9, $10, $11,
      $12, $13, $14, $15,
      $16, $17, $18, $19, $20
    )
    RETURNING *`,
    [
      userId,
      amountInt,
      details.design || null,
      details.designName || null,
      details.designGradient || null,
      details.occasion || null,
      details.font || null,
      details.fontName || null,
      details.recipientName,
      details.recipientEmail || null,
      details.recipientPhone || null,
      details.senderName || null,
      details.senderEmail || null,
      details.personalMessage || null,
      details.deliveryMethod || 'email',
      cleanDeliveryDate,
      status,
      paymentMethod,
      paymentStatus,
      invoiceNumber,
    ],
  )

  return { request: inserted.rows[0] ?? null, created: true }
}

/**
 * Idempotently finalises a Paystack/card gift card checkout:
 *   1. Atomically claims the pending transaction row (status <> 'completed').
 *   2. Creates the paid invoice.
 *   3. Persists the paid gift_card_requests row.
 *   4. Sends receipt, invoice, admin order alert, and in-app notification.
 *   5. Cleans up any abandoned_payments record.
 */
export async function finalizeGiftCardPaystackPayment({
  transaction,
  paystackReference,
  amount,
  customerEmail,
  channelLabel = 'Paystack',
}: {
  transaction: Transaction
  paystackReference?: string
  amount?: number
  customerEmail?: string
  channelLabel?: string
}): Promise<{
  finalized: boolean
  alreadyProcessed: boolean
  transaction: Transaction
  invoiceNumber?: string | null
  giftCardRequest?: GiftCardRequestRecord | null
}> {
  const claim = await query<Transaction>(
    `UPDATE transactions
        SET status = 'completed',
            paystack_reference = COALESCE(paystack_reference, $2),
            updated_at = NOW()
      WHERE id = $1
        AND status <> 'completed'
     RETURNING *, reference AS payment_reference`,
    [transaction.id, paystackReference || null],
  )

  if (claim.rows.length === 0) {
    return {
      finalized: false,
      alreadyProcessed: true,
      transaction,
    }
  }

  const claimedTx = claim.rows[0]
  const paymentReference =
    claimedTx.payment_reference || paystackReference || String(claimedTx.id)
  const finalAmount = Math.round(Number(amount ?? claimedTx.amount) || 0)

  const meta = (claimedTx.metadata || {}) as {
    itemDetails?: Record<string, unknown>
  }
  const rawDetails = meta.itemDetails || {}

  const user = await getUserById(String(claimedTx.user_id))
  const fullSenderName =
    String(rawDetails.senderName || '').trim() ||
    (user ? `${user.first_name || ''} ${user.last_name || ''}`.trim() : '') ||
    'Customer'
  const senderEmail = user?.email || customerEmail || ''
  const recipientName = String(rawDetails.recipientName || 'Recipient')
  const occasion = String(rawDetails.occasion || 'Gift Card')
  const designName = String(rawDetails.designName || rawDetails.design || 'Custom Design')

  // 1. Create invoice (best effort)
  let invoiceNumber: string | null = null
  try {
    const invoice = await createInvoice(
      claimedTx.user_id,
      claimedTx.id,
      finalAmount,
      [
        {
          description: `Gift Card for ${recipientName} (${occasion})`,
          amount: finalAmount,
          quantity: 1,
        },
      ],
      {
        name: fullSenderName,
        email: senderEmail,
        payment_method: channelLabel,
        payment_reference: paymentReference,
        item_type: 'gift_card',
      },
    )
    invoiceNumber = invoice?.invoice_number ?? null
  } catch (err) {
    console.error('[finalizeGiftCardPaystackPayment] invoice failed:', err)
  }

  // 2. Persist gift card request row (idempotent by payment_reference)
  let giftCardRequest: GiftCardRequestRecord | null = null
  try {
    const details: GiftCardDetailsInput = {
      amount: finalAmount,
      design: rawDetails.design ? String(rawDetails.design) : undefined,
      designName,
      designGradient: rawDetails.designGradient ? String(rawDetails.designGradient) : undefined,
      occasion,
      font: rawDetails.font ? String(rawDetails.font) : undefined,
      fontName: rawDetails.fontName ? String(rawDetails.fontName) : undefined,
      recipientName,
      recipientEmail: rawDetails.recipientEmail ? String(rawDetails.recipientEmail) : undefined,
      recipientPhone: rawDetails.recipientPhone ? String(rawDetails.recipientPhone) : undefined,
      senderName: fullSenderName,
      senderEmail,
      personalMessage: rawDetails.personalMessage ? String(rawDetails.personalMessage) : undefined,
      deliveryMethod: rawDetails.deliveryMethod ? String(rawDetails.deliveryMethod) : 'email',
      deliveryDate: rawDetails.deliveryDate ? String(rawDetails.deliveryDate) : null,
    }

    const upserted = await upsertGiftCardRequest({
      userId: String(claimedTx.user_id),
      details,
      status: 'processing',
      paymentReference,
      paymentMethod: claimedTx.payment_method || 'paystack',
      paymentStatus: 'paid',
      invoiceNumber,
    })
    giftCardRequest = upserted.request
  } catch (err) {
    console.error('[finalizeGiftCardPaystackPayment] upsert gift card failed:', err)
  }

  // 3. Emails (best effort)
  const paymentDate = new Date().toLocaleDateString('en-NG', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })

  try {
    if (senderEmail) {
      await sendGiftCardPaymentReceipt({
        userEmail: senderEmail,
        userName: fullSenderName,
        amount: finalAmount,
        recipientName,
        occasion,
        designName,
        transactionRef: paymentReference,
        paymentDate,
      })

      if (invoiceNumber) {
        await sendInvoiceEmail({
          email: senderEmail,
          firstName: user?.first_name || fullSenderName,
          invoiceNumber,
          amount: finalAmount,
          items: [
            {
              description: `Gift Card for ${recipientName} (${occasion})`,
              amount: finalAmount,
              quantity: 1,
            },
          ],
          paymentMethod: channelLabel,
          paymentReference,
        })
      }
    }

    await sendGiftCardRequestToAdmin({
      amount: finalAmount,
      design: String(rawDetails.design || ''),
      designName,
      designGradient: rawDetails.designGradient ? String(rawDetails.designGradient) : undefined,
      occasion,
      font: String(rawDetails.font || ''),
      fontName: rawDetails.fontName ? String(rawDetails.fontName) : undefined,
      recipientName,
      recipientEmail: String(rawDetails.recipientEmail || ''),
      recipientPhone: String(rawDetails.recipientPhone || ''),
      senderName: fullSenderName,
      senderEmail,
      personalMessage: String(rawDetails.personalMessage || ''),
      deliveryMethod: String(rawDetails.deliveryMethod || 'email'),
      deliveryDate: normalizeDeliveryDate(
        rawDetails.deliveryDate ? String(rawDetails.deliveryDate) : null,
      ) || '',
      isPaid: true,
      paymentMethod: channelLabel,
      paymentReference,
    })

    if (
      giftCardRequest?.id &&
      isImmediateEmailDelivery(
        giftCardRequest.delivery_method,
        giftCardRequest.delivery_date,
      )
    ) {
      const delivery = await deliverGiftCardToRecipient(giftCardRequest.id)
      if (delivery.record) {
        giftCardRequest = delivery.record
      }
    }
  } catch (err) {
    console.error('[finalizeGiftCardPaystackPayment] emails failed:', err)
  }

  // 4. In-app notification
  try {
    const { notifyUser } = await import('./notifications')
    await notifyUser({
      userId: String(claimedTx.user_id),
      title: 'Gift card order confirmed',
      message: `Your ₦${finalAmount.toLocaleString('en-NG')} gift card for ${recipientName} is confirmed and being prepared.`,
      type: 'status_update',
      referenceType: 'transaction',
      referenceId: paymentReference,
      actionUrl: `/dashboard/transactions/${encodeURIComponent(paymentReference)}`,
      priority: 'normal',
    })
  } catch (err) {
    console.error('[finalizeGiftCardPaystackPayment] notify failed:', err)
  }

  // 5. Cleanup abandoned_payments
  try {
    const abandoned = await query<{ id: number }>(
      `SELECT id FROM abandoned_payments
        WHERE user_id = $1 AND payment_type = 'gift_card'
        ORDER BY created_at DESC LIMIT 1`,
      [claimedTx.user_id],
    )
    if (abandoned.rows[0]) {
      await deleteAbandonedPayment(abandoned.rows[0].id)
    }
  } catch (err) {
    console.error('[finalizeGiftCardPaystackPayment] abandoned cleanup failed:', err)
  }

  return {
    finalized: true,
    alreadyProcessed: false,
    transaction: claimedTx,
    invoiceNumber,
    giftCardRequest,
  }
}

/**
 * Records a gift card request paid directly from the customer's wallet
 * (after /api/wallet/pay debited their balance). Idempotent by
 * payment_reference so double-submits never send duplicate emails or rows.
 */
export async function recordWalletPaidGiftCard({
  user,
  transaction,
  itemDetails,
  invoiceNumber,
}: {
  user: { id: string; email: string; first_name?: string; last_name?: string }
  transaction: Transaction
  itemDetails: GiftCardDetailsInput
  invoiceNumber?: string | null
}): Promise<{ request: GiftCardRequestRecord | null; created: boolean }> {
  const paymentReference =
    transaction.payment_reference ||
    (transaction as { reference?: string }).reference ||
    String(transaction.id)

  const fullSenderName =
    itemDetails.senderName?.trim() ||
    `${user.first_name || ''} ${user.last_name || ''}`.trim() ||
    'Customer'

  const { request, created } = await upsertGiftCardRequest({
    userId: String(user.id),
    details: {
      ...itemDetails,
      senderName: fullSenderName,
      senderEmail: user.email,
    },
    status: 'processing',
    paymentReference,
    paymentMethod: 'wallet',
    paymentStatus: 'paid',
    invoiceNumber: invoiceNumber || null,
  })

  if (created) {
    const paymentDate = new Date().toLocaleDateString('en-NG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })

    try {
      await sendGiftCardPaymentReceipt({
        userEmail: user.email,
        userName: fullSenderName,
        amount: Math.round(Number(itemDetails.amount) || Number(transaction.amount) || 0),
        recipientName: itemDetails.recipientName,
        occasion: itemDetails.occasion || 'Special Occasion',
        designName: itemDetails.designName || itemDetails.design || 'Custom Design',
        transactionRef: paymentReference,
        paymentDate,
      })

      await sendGiftCardRequestToAdmin({
        amount: Math.round(Number(itemDetails.amount) || Number(transaction.amount) || 0),
        design: itemDetails.design || '',
        designName: itemDetails.designName,
        designGradient: itemDetails.designGradient,
        occasion: itemDetails.occasion || 'Special Occasion',
        font: itemDetails.font || '',
        fontName: itemDetails.fontName,
        recipientName: itemDetails.recipientName,
        recipientEmail: itemDetails.recipientEmail || '',
        recipientPhone: itemDetails.recipientPhone || '',
        senderName: fullSenderName,
        senderEmail: user.email,
        personalMessage: itemDetails.personalMessage || '',
        deliveryMethod: itemDetails.deliveryMethod || 'email',
        deliveryDate: normalizeDeliveryDate(itemDetails.deliveryDate) || '',
        isPaid: true,
        paymentMethod: 'Wallet',
        paymentReference,
      })

      if (
        request?.id &&
        isImmediateEmailDelivery(request.delivery_method, request.delivery_date)
      ) {
        await deliverGiftCardToRecipient(request.id)
      }
    } catch (err) {
      console.error('[recordWalletPaidGiftCard] email failed:', err)
    }

    try {
      const { notifyUser } = await import('./notifications')
      await notifyUser({
        userId: String(user.id),
        title: 'Gift card order confirmed',
        message: `Your ₦${Number(itemDetails.amount || transaction.amount).toLocaleString('en-NG')} gift card for ${itemDetails.recipientName} has been paid from your wallet.`,
        type: 'status_update',
        referenceType: 'transaction',
        referenceId: paymentReference,
        actionUrl: `/dashboard/transactions/${encodeURIComponent(paymentReference)}`,
        priority: 'normal',
      })
    } catch (err) {
      console.error('[recordWalletPaidGiftCard] notify failed:', err)
    }
  }

  return { request, created }
}

/**
 * Re-creates gift_card_requests rows for gift card payments that completed
 * but never got a row (e.g. the insert failed after the transaction was
 * claimed, which the Paystack finaliser only logs). Covers both Paystack
 * (`metadata.type = 'gift_card'`) and wallet-paid gift cards. Sends no
 * emails — it only makes the purchase visible to admins and staff.
 *
 * Only looks at transactions completed more than 10 minutes ago so it never
 * races the normal wallet flow (/api/wallet/pay then /api/gift-card-request).
 */
export async function backfillPaidGiftCardRequests(
  limit = 50,
): Promise<{ checked: number; created: number }> {
  await ensureGiftCardSchema()

  const missing = await query<
    Transaction & {
      user_email: string | null
      user_first_name: string | null
      user_last_name: string | null
    }
  >(
    `SELECT t.*,
            t.reference AS payment_reference,
            u.email AS user_email,
            u.first_name AS user_first_name,
            u.last_name AS user_last_name
       FROM transactions t
       LEFT JOIN users u ON CAST(u.id AS TEXT) = CAST(t.user_id AS TEXT)
      WHERE t.status = 'completed'
        AND t.metadata->>'type' = 'gift_card'
        AND COALESCE(t.updated_at, t.created_at) < NOW() - INTERVAL '10 minutes'
        AND NOT EXISTS (
          SELECT 1 FROM gift_card_requests g
           WHERE g.payment_reference = t.reference
              OR (t.paystack_reference IS NOT NULL AND g.payment_reference = t.paystack_reference)
        )
      ORDER BY t.created_at DESC
      LIMIT $1`,
    [limit],
  )

  let created = 0
  for (const tx of missing.rows) {
    try {
      const meta = (tx.metadata || {}) as { itemDetails?: Record<string, unknown> }
      const d = meta.itemDetails || {}
      const str = (v: unknown) => (v == null || v === '' ? undefined : String(v))
      const senderName =
        str(d.senderName)?.trim() ||
        `${tx.user_first_name || ''} ${tx.user_last_name || ''}`.trim() ||
        'Customer'

      let invoiceNumber: string | null = null
      try {
        const inv = await query<{ invoice_number: string }>(
          `SELECT invoice_number FROM invoices WHERE transaction_id = $1 LIMIT 1`,
          [tx.id],
        )
        invoiceNumber = inv.rows[0]?.invoice_number ?? null
      } catch {
        // invoices are optional here
      }

      const result = await upsertGiftCardRequest({
        userId: String(tx.user_id),
        details: {
          amount: Math.round(Number(d.amount) || Number(tx.amount) || 0),
          design: str(d.design),
          designName: str(d.designName),
          designGradient: str(d.designGradient),
          occasion: str(d.occasion),
          font: str(d.font),
          fontName: str(d.fontName),
          recipientName: str(d.recipientName) || 'Recipient',
          recipientEmail: str(d.recipientEmail),
          recipientPhone: str(d.recipientPhone),
          senderName,
          senderEmail: tx.user_email || undefined,
          personalMessage: str(d.personalMessage),
          deliveryMethod: str(d.deliveryMethod) || 'email',
          deliveryDate: str(d.deliveryDate) || null,
        },
        status: 'processing',
        paymentReference: tx.payment_reference || String(tx.id),
        paymentMethod: tx.payment_method || null,
        paymentStatus: 'paid',
        invoiceNumber,
      })
      if (result.created) created++
    } catch (err) {
      console.error('[backfillPaidGiftCardRequests] could not restore', tx.payment_reference, err)
    }
  }

  return { checked: missing.rows.length, created }
}
