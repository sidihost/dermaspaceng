import crypto from 'node:crypto'
import { isDatabaseConfigured, query } from './db'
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
import { invalidateAfterQueueWrite } from './stats-cache'
import { buildGiftCardVerificationCodeIfConfigured } from './gift-card-verification'
import { GIFT_CARD_USE_SCHEMA_STATEMENTS } from './gift-card-redemption'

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
  id: number | string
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
  used_at?: string | null
  used_by?: string | null
  used_location?: string | null
  created_at: string
  updated_at: string
}

let schemaReadyPromise: Promise<void> | null = null
let paymentRefUniqueIndexReady = false
let idRequiresExplicitUuid = false

function parseTransactionMetadata(raw: unknown): Record<string, unknown> {
  if (!raw) return {}
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {}
    } catch {
      return {}
    }
  }
  return typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
}

function parseGiftCardDescription(description?: string | null): {
  recipientName?: string
  occasion?: string
} {
  if (!description) return {}
  const parenMatch = description.match(/gift\s+card\s+for\s+(.+?)(?:\s*\(([^)]+)\))?$/i)
  if (parenMatch) {
    const rawRecipient = parenMatch[1]?.trim()
    let recipientName = rawRecipient
    let occasion = parenMatch[2]?.trim()
    if (!occasion && rawRecipient && rawRecipient.includes(' - ')) {
      const parts = rawRecipient.split(/\s+-\s+/)
      if (parts.length >= 2) {
        recipientName = parts.slice(0, -1).join(' - ').trim()
        occasion = parts[parts.length - 1]?.trim()
      }
    }
    return {
      ...(recipientName ? { recipientName } : {}),
      ...(occasion ? { occasion } : {}),
    }
  }
  return {}
}

function isMissingOnConflictIndexError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { code?: string; message?: string }
  if (e.code === '42P10') return true
  const msg = String(e.message || '').toLowerCase()
  return msg.includes('no unique or exclusion constraint matching the on conflict')
}

function getTransactionRef(tx: Partial<Transaction> & { reference?: string | null }): string | null {
  const ref = tx.payment_reference || tx.reference || tx.paystack_reference || null
  return ref ? String(ref).trim() || null : null
}

/**
 * Ensures `gift_card_requests` and payment-tracking columns exist in
 * live databases where SQL migrations haven't been re-run yet.
 */
export async function ensureGiftCardSchema(): Promise<void> {
  if (!isDatabaseConfigured(process.env.DATABASE_URL)) return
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
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS design VARCHAR(50)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS design_name VARCHAR(100)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS design_gradient VARCHAR(100)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS occasion VARCHAR(50)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS font VARCHAR(50)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS font_name VARCHAR(100)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS recipient_phone VARCHAR(50)`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS personal_message TEXT`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS delivery_method VARCHAR(50) DEFAULT 'email'`,
        `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS delivery_date DATE`,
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
        ...GIFT_CARD_USE_SCHEMA_STATEMENTS,
        `ALTER TABLE gift_card_requests ALTER COLUMN recipient_email DROP NOT NULL`,
      ]
      let allColumnsOk = true
      for (const stmt of alterStatements) {
        try {
          await query(stmt)
        } catch (stmtErr) {
          if (!stmt.includes('DROP NOT NULL')) {
            allColumnsOk = false
          }
          console.warn('[ensureGiftCardSchema] non-fatal schema step skipped:', stmt, stmtErr)
        }
      }

      try {
        const idColRes = await query<{ data_type: string; column_default: string | null }>(
          `SELECT data_type, column_default
             FROM information_schema.columns
            WHERE table_schema = current_schema()
              AND table_name = 'gift_card_requests'
              AND column_name = 'id'
            LIMIT 1`,
        )
        const idCol = idColRes.rows[0]
        if (idCol) {
          const dt = String(idCol.data_type || '').toLowerCase()
          const hasDefault = Boolean(idCol.column_default && String(idCol.column_default).trim())
          idRequiresExplicitUuid =
            !hasDefault &&
            (dt.includes('character') || dt === 'text' || dt === 'uuid')
        }
      } catch (probeErr) {
        console.warn('[ensureGiftCardSchema] id column probe skipped:', probeErr)
      }

      try {
        await query(
          `CREATE UNIQUE INDEX IF NOT EXISTS idx_gift_card_requests_payment_ref ON gift_card_requests(payment_reference) WHERE payment_reference IS NOT NULL`,
        )
        paymentRefUniqueIndexReady = true
      } catch (indexErr) {
        paymentRefUniqueIndexReady = false
        console.warn('[ensureGiftCardSchema] payment_reference unique index unavailable:', indexErr)
      }
      if (!allColumnsOk) {
        schemaReadyPromise = null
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
  requestId: number | string,
  opts: { force?: boolean } = {},
): Promise<{ sent: boolean; record: GiftCardRequestRecord | null }> {
  await ensureGiftCardSchema()
  const requestIdStr = String(requestId)

  let row: GiftCardRequestRecord | null = null
  const wasClaimed = !opts.force

  if (opts.force) {
    const res = await query<GiftCardRequestRecord>(
      `SELECT * FROM gift_card_requests WHERE id::text = $1::text LIMIT 1`,
      [requestIdStr],
    )
    row = res.rows[0] ?? null
  } else {
    const claim = await query<GiftCardRequestRecord>(
      `UPDATE gift_card_requests
          SET recipient_notified_at = NOW(),
              updated_at = NOW()
        WHERE id::text = $1::text
          AND recipient_notified_at IS NULL
          AND used_at IS NULL
          AND recipient_email IS NOT NULL
          AND TRIM(recipient_email) <> ''
        RETURNING *`,
      [requestIdStr],
    )
    row = claim.rows[0] ?? null
  }

  // Only the recipient's own address; never the buyer's as a stand-in.
  // A used card is not sent again: its code no longer buys anything.
  if (!row || !row.recipient_email || !row.recipient_email.includes('@') || row.used_at) {
    return { sent: false, record: row }
  }

  // The signed code reception scans. Built here, for this email only.
  const verificationCode = buildGiftCardVerificationCodeIfConfigured(row.id)
  if (!verificationCode) {
    console.warn('[deliverGiftCardToRecipient] no gift card signing secret; sending without a code for request', String(row.id))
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
      verificationCode,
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
          WHERE id::text = $1::text
          RETURNING *`,
        [requestIdStr],
      )
      row = updated.rows[0] ?? row
    }
    return { sent: true, record: row }
  }

  if (wasClaimed) {
    await query(
      `UPDATE gift_card_requests
          SET recipient_notified_at = NULL
        WHERE id::text = $1::text`,
      [requestIdStr],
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
  const safeRecipientName = String(details.recipientName || '').trim() || 'Recipient'
  const safeRecipientEmail = String(details.recipientEmail || '').trim()
  const safeSenderName = String(details.senderName || '').trim() || 'Customer'
  const safeSenderEmail = String(details.senderEmail || '').trim()

  const insertColumns = [
    ...(idRequiresExplicitUuid ? ['id'] : []),
    'user_id',
    'amount',
    'design',
    'design_name',
    'design_gradient',
    'occasion',
    'font',
    'font_name',
    'recipient_name',
    'recipient_email',
    'recipient_phone',
    'sender_name',
    'sender_email',
    'personal_message',
    'delivery_method',
    'delivery_date',
    'status',
    ...(paymentReference ? ['payment_reference'] : []),
    'payment_method',
    'payment_status',
    'invoice_number',
  ]

  const baseValues: unknown[] = [
    ...(idRequiresExplicitUuid ? [crypto.randomUUID()] : []),
    userId,
    amountInt,
    details.design || null,
    details.designName || null,
    details.designGradient || null,
    details.occasion || null,
    details.font || null,
    details.fontName || null,
    safeRecipientName,
    safeRecipientEmail,
    details.recipientPhone || null,
    safeSenderName,
    safeSenderEmail,
    details.personalMessage || null,
    details.deliveryMethod || 'email',
    cleanDeliveryDate,
    status,
    ...(paymentReference ? [paymentReference] : []),
    paymentMethod,
    paymentStatus,
    invoiceNumber,
  ]

  const placeholders = baseValues.map((_, idx) => `$${idx + 1}`).join(', ')

  if (paymentReference) {
    if (paymentRefUniqueIndexReady) {
      try {
        const inserted = await query<GiftCardRequestRecord>(
          `INSERT INTO gift_card_requests (${insertColumns.join(', ')})
           VALUES (${placeholders})
           ON CONFLICT (payment_reference) WHERE payment_reference IS NOT NULL DO NOTHING
           RETURNING *`,
          baseValues,
        )

        if (inserted.rows[0]) {
          invalidateAfterQueueWrite().catch(() => {})
          return { request: inserted.rows[0], created: true }
        }

        const existing = await query<GiftCardRequestRecord>(
          `SELECT * FROM gift_card_requests WHERE payment_reference = $1 LIMIT 1`,
          [paymentReference],
        )
        return { request: existing.rows[0] ?? null, created: false }
      } catch (err) {
        if (!isMissingOnConflictIndexError(err)) {
          throw err
        }
        paymentRefUniqueIndexReady = false
        console.warn('[upsertGiftCardRequest] falling back without ON CONFLICT index:', err)
      }
    }

    const existing = await query<GiftCardRequestRecord>(
      `SELECT * FROM gift_card_requests WHERE payment_reference = $1 LIMIT 1`,
      [paymentReference],
    )
    if (existing.rows[0]) {
      return { request: existing.rows[0], created: false }
    }

    const inserted = await query<GiftCardRequestRecord>(
      `INSERT INTO gift_card_requests (${insertColumns.join(', ')})
       VALUES (${placeholders})
       RETURNING *`,
      baseValues,
    )
    if (inserted.rows[0]) {
      invalidateAfterQueueWrite().catch(() => {})
    }
    return { request: inserted.rows[0] ?? null, created: Boolean(inserted.rows[0]) }
  }

  const inserted = await query<GiftCardRequestRecord>(
    `INSERT INTO gift_card_requests (${insertColumns.join(', ')})
     VALUES (${placeholders})
     RETURNING *`,
    baseValues,
  )

  if (inserted.rows[0]) {
    invalidateAfterQueueWrite().catch(() => {})
  }
  return { request: inserted.rows[0] ?? null, created: true }
}

/**
 * Ensures a paid gift card `transactions` row has a corresponding row in
 * `gift_card_requests`. Safe and idempotent to call on retries, admin loads,
 * and user history loads so previously stranded paid orders recover automatically.
 */
export async function ensureGiftCardRowForTransaction(
  transaction: Transaction & { reference?: string | null },
  opts: {
    amount?: number
    customerEmail?: string
    paystackReference?: string
    invoiceNumber?: string | null
  } = {},
): Promise<{ request: GiftCardRequestRecord | null; created: boolean }> {
  await ensureGiftCardSchema()

  const paymentReference = getTransactionRef(transaction) || opts.paystackReference || String(transaction.id)
  const altRef = transaction.paystack_reference || opts.paystackReference || null

  try {
    const existing = await query<GiftCardRequestRecord>(
      `SELECT * FROM gift_card_requests
        WHERE payment_reference = $1
           OR ($2::text IS NOT NULL AND payment_reference = $2::text)
        LIMIT 1`,
      [paymentReference, altRef],
    )
    if (existing.rows[0]) {
      return { request: existing.rows[0], created: false }
    }
  } catch (err) {
    console.warn('[ensureGiftCardRowForTransaction] lookup failed:', err)
  }

  const meta = parseTransactionMetadata(transaction.metadata)
  const nestedDetails =
    meta.itemDetails && typeof meta.itemDetails === 'object'
      ? (meta.itemDetails as Record<string, unknown>)
      : meta
  const parsedDesc = parseGiftCardDescription(transaction.description)

  let user: Awaited<ReturnType<typeof getUserById>> = null
  try {
    user = await getUserById(String(transaction.user_id))
  } catch {
    user = null
  }

  let invoiceNumber = opts.invoiceNumber ?? null
  if (!invoiceNumber && transaction.id) {
    try {
      const invRes = await query<{ invoice_number: string }>(
        `SELECT invoice_number FROM invoices WHERE transaction_id = $1 LIMIT 1`,
        [transaction.id],
      )
      invoiceNumber = invRes.rows[0]?.invoice_number ?? null
    } catch {
      invoiceNumber = null
    }
  }

  const finalAmount = Math.max(
    1,
    Math.round(Number(opts.amount ?? nestedDetails.amount ?? transaction.amount) || 0),
  )
  const fullSenderName =
    String(nestedDetails.senderName || '').trim() ||
    (user ? `${user.first_name || ''} ${user.last_name || ''}`.trim() : '') ||
    'Customer'
  const senderEmail =
    user?.email ||
    String(nestedDetails.senderEmail || '').trim() ||
    opts.customerEmail ||
    ''
  const recipientName =
    String(nestedDetails.recipientName || '').trim() ||
    parsedDesc.recipientName ||
    'Recipient'
  const occasion =
    String(nestedDetails.occasion || '').trim() ||
    parsedDesc.occasion ||
    'Gift Card'
  const designName = String(nestedDetails.designName || nestedDetails.design || 'Custom Design')

  const details: GiftCardDetailsInput = {
    amount: finalAmount,
    design: nestedDetails.design ? String(nestedDetails.design) : undefined,
    designName,
    designGradient: nestedDetails.designGradient ? String(nestedDetails.designGradient) : undefined,
    occasion,
    font: nestedDetails.font ? String(nestedDetails.font) : undefined,
    fontName: nestedDetails.fontName ? String(nestedDetails.fontName) : undefined,
    recipientName,
    recipientEmail: nestedDetails.recipientEmail ? String(nestedDetails.recipientEmail) : undefined,
    recipientPhone: nestedDetails.recipientPhone ? String(nestedDetails.recipientPhone) : undefined,
    senderName: fullSenderName,
    senderEmail: senderEmail || undefined,
    personalMessage: nestedDetails.personalMessage ? String(nestedDetails.personalMessage) : undefined,
    deliveryMethod: nestedDetails.deliveryMethod ? String(nestedDetails.deliveryMethod) : 'email',
    deliveryDate: nestedDetails.deliveryDate ? String(nestedDetails.deliveryDate) : null,
  }

  return upsertGiftCardRequest({
    userId: String(transaction.user_id),
    details,
    status: 'processing',
    paymentReference,
    paymentMethod: transaction.payment_method || 'paystack',
    paymentStatus: 'paid',
    invoiceNumber,
  })
}

/**
 * Scans completed gift card transactions that lack a `gift_card_requests` row
 * and silently backfills them so neither admins nor customers ever miss a paid order.
 */
export async function backfillMissingGiftCardRequestsFromTransactions(opts: {
  userId?: string | number
  limit?: number
} = {}): Promise<number> {
  if (!isDatabaseConfigured(process.env.DATABASE_URL)) return 0
  await ensureGiftCardSchema()

  const limit = Math.max(1, Math.min(100, opts.limit ?? 50))
  const hasUserFilter = opts.userId !== undefined && opts.userId !== null && String(opts.userId).trim() !== ''

  const missingSql = hasUserFilter
    ? `SELECT t.*, t.reference AS payment_reference
         FROM transactions t
        WHERE t.status = 'completed'
          AND t.user_id::text = $1::text
          AND (
            COALESCE(t.metadata->>'type', '') = 'gift_card'
            OR COALESCE(t.metadata->>'item_type', '') = 'gift_card'
            OR LOWER(COALESCE(t.description, '')) LIKE '%gift card%'
          )
          AND NOT EXISTS (
            SELECT 1 FROM gift_card_requests gcr
             WHERE gcr.payment_reference = t.reference
                OR (t.paystack_reference IS NOT NULL AND gcr.payment_reference = t.paystack_reference)
          )
        ORDER BY t.created_at DESC
        LIMIT $2`
    : `SELECT t.*, t.reference AS payment_reference
         FROM transactions t
        WHERE t.status = 'completed'
          AND (
            COALESCE(t.metadata->>'type', '') = 'gift_card'
            OR COALESCE(t.metadata->>'item_type', '') = 'gift_card'
            OR LOWER(COALESCE(t.description, '')) LIKE '%gift card%'
          )
          AND NOT EXISTS (
            SELECT 1 FROM gift_card_requests gcr
             WHERE gcr.payment_reference = t.reference
                OR (t.paystack_reference IS NOT NULL AND gcr.payment_reference = t.paystack_reference)
          )
        ORDER BY t.created_at DESC
        LIMIT $1`

  const params = hasUserFilter ? [String(opts.userId), limit] : [limit]

  let rows: Array<Transaction & { reference?: string | null }> = []
  try {
    const res = await query<Transaction & { reference?: string | null }>(missingSql, params)
    rows = res.rows
  } catch (err) {
    console.warn('[backfillMissingGiftCardRequests] json query failed, trying description fallback:', err)
    try {
      const fallbackSql = hasUserFilter
        ? `SELECT t.*, t.reference AS payment_reference
             FROM transactions t
            WHERE t.status = 'completed'
              AND t.user_id::text = $1::text
              AND LOWER(COALESCE(t.description, '')) LIKE '%gift card%'
              AND NOT EXISTS (
                SELECT 1 FROM gift_card_requests gcr
                 WHERE gcr.payment_reference = t.reference
                    OR (t.paystack_reference IS NOT NULL AND gcr.payment_reference = t.paystack_reference)
              )
            ORDER BY t.created_at DESC
            LIMIT $2`
        : `SELECT t.*, t.reference AS payment_reference
             FROM transactions t
            WHERE t.status = 'completed'
              AND LOWER(COALESCE(t.description, '')) LIKE '%gift card%'
              AND NOT EXISTS (
                SELECT 1 FROM gift_card_requests gcr
                 WHERE gcr.payment_reference = t.reference
                    OR (t.paystack_reference IS NOT NULL AND gcr.payment_reference = t.paystack_reference)
              )
            ORDER BY t.created_at DESC
            LIMIT $1`
      const fallbackRes = await query<Transaction & { reference?: string | null }>(fallbackSql, params)
      rows = fallbackRes.rows
    } catch (fallbackErr) {
      console.warn('[backfillMissingGiftCardRequests] fallback failed:', fallbackErr)
      return 0
    }
  }

  let recovered = 0
  for (const tx of rows) {
    try {
      const result = await ensureGiftCardRowForTransaction(tx)
      if (result.created) recovered++
    } catch (err) {
      console.error('[backfillMissingGiftCardRequests] failed for tx', tx.id, err)
    }
  }
  if (recovered > 0) {
    invalidateAfterQueueWrite().catch(() => {})
  }
  return recovered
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
    let repairedRequest: GiftCardRequestRecord | null = null
    try {
      const repaired = await ensureGiftCardRowForTransaction(transaction, {
        amount,
        customerEmail,
        paystackReference,
      })
      repairedRequest = repaired.request
    } catch (repairErr) {
      console.error('[finalizeGiftCardPaystackPayment] repair on alreadyProcessed failed:', repairErr)
    }
    return {
      finalized: false,
      alreadyProcessed: true,
      transaction,
      giftCardRequest: repairedRequest,
    }
  }

  const claimedTx = claim.rows[0]
  const paymentReference =
    claimedTx.payment_reference || paystackReference || String(claimedTx.id)
  const finalAmount = Math.round(Number(amount ?? claimedTx.amount) || 0)

  const meta = parseTransactionMetadata(claimedTx.metadata)
  const rawDetails =
    meta.itemDetails && typeof meta.itemDetails === 'object'
      ? (meta.itemDetails as Record<string, unknown>)
      : meta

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
