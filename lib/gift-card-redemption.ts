/**
 * Whole-card use of a gift card at reception.
 *
 * Marking is one conditional UPDATE: it only matches a paid, approved or
 * completed card that has not been used, so two taps at the same moment
 * cannot both succeed (Postgres re-checks the WHERE after the first
 * commit and the second update matches nothing). `completed` keeps its
 * meaning of "delivered"; use lives in its own columns.
 */

export type GiftCardQuery = <T = Record<string, unknown>>(
  text: string,
  params?: unknown[],
) => Promise<{ rows: T[] }>

export interface GiftCardUseRow {
  id: number | string
  status: string | null
  payment_status: string | null
  used_at: string | null
  used_by: string | null
  used_by_name: string | null
  used_location: string | null
}

// Plain objects, not discriminated unions: the repo's tsconfig is not strict,
// so `if (!result.ok)` would not narrow a union.
export interface MarkGiftCardUsedResult {
  ok: boolean
  /** Set when ok is false. */
  reason: 'not_found' | 'already_used' | 'not_redeemable' | null
  card: GiftCardUseRow | null
}

export interface UndoGiftCardUseResult {
  ok: boolean
  /** Set when ok is false. */
  reason: 'not_found' | 'not_used' | null
  previous: { used_at: string | Date | null; used_by: string | null; used_location: string | null } | null
}

/** Additive and idempotent; run by ensureGiftCardSchema and scripts/550-gift-card-used.sql. */
export const GIFT_CARD_USE_SCHEMA_STATEMENTS = [
  `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ`,
  `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS used_by TEXT`,
  `ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS used_location VARCHAR(120)`,
] as const

const SELECT_USE = `
  SELECT g.id, g.status, g.payment_status, g.used_at, g.used_by, g.used_location,
         NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), '') AS used_by_name
    FROM gift_card_requests g
    LEFT JOIN users u ON CAST(u.id AS TEXT) = CAST(g.used_by AS TEXT)
   WHERE g.id::text = $1::text
   LIMIT 1`

export async function readGiftCardUse(query: GiftCardQuery, id: string): Promise<GiftCardUseRow | null> {
  const res = await query<GiftCardUseRow>(SELECT_USE, [id])
  return res.rows[0] ?? null
}

export async function markGiftCardUsed(
  query: GiftCardQuery,
  input: { id: string; userId: string; location?: string | null },
): Promise<MarkGiftCardUsedResult> {
  const updated = await query<{ id: number | string }>(
    `UPDATE gift_card_requests
        SET used_at = NOW(), used_by = $2, used_location = $3, updated_at = NOW()
      WHERE id::text = $1::text
        AND used_at IS NULL
        AND LOWER(TRIM(COALESCE(payment_status, ''))) = 'paid'
        AND LOWER(TRIM(COALESCE(status, ''))) IN ('approved', 'completed')
      RETURNING id`,
    [input.id, input.userId, input.location?.trim() || null],
  )
  const card = await readGiftCardUse(query, input.id)
  if (updated.rows[0] && card) return { ok: true, reason: null, card }
  if (!card) return { ok: false, reason: 'not_found', card: null }
  if (card.used_at) return { ok: false, reason: 'already_used', card }
  return { ok: false, reason: 'not_redeemable', card }
}

export async function undoGiftCardUse(query: GiftCardQuery, input: { id: string }): Promise<UndoGiftCardUseResult> {
  const res = await query<{ previous_used_at: string | Date | null; previous_used_by: string | null; previous_used_location: string | null }>(
    `WITH prev AS (
       SELECT id, used_at, used_by, used_location
         FROM gift_card_requests
        WHERE id::text = $1::text AND used_at IS NOT NULL
        FOR UPDATE
     )
     UPDATE gift_card_requests g
        SET used_at = NULL, used_by = NULL, used_location = NULL, updated_at = NOW()
       FROM prev
      WHERE g.id = prev.id
      RETURNING prev.used_at AS previous_used_at, prev.used_by AS previous_used_by,
                prev.used_location AS previous_used_location`,
    [input.id],
  )
  const row = res.rows[0]
  if (row) {
    return {
      ok: true,
      reason: null,
      previous: { used_at: row.previous_used_at, used_by: row.previous_used_by, used_location: row.previous_used_location },
    }
  }
  const exists = await query(`SELECT 1 FROM gift_card_requests WHERE id::text = $1::text LIMIT 1`, [input.id])
  return { ok: false, reason: exists.rows[0] ? 'not_used' : 'not_found', previous: null }
}

/** Plain words for each refusal, shown to reception as-is. */
export function giftCardUseRefusal(reason: 'not_found' | 'already_used' | 'not_redeemable' | 'not_used'): { status: number; error: string } {
  switch (reason) {
    case 'not_found':
      return { status: 404, error: 'Gift card request not found' }
    case 'already_used':
      return { status: 409, error: 'This gift card has already been used.' }
    case 'not_used':
      return { status: 409, error: 'This gift card is not marked as used.' }
    default:
      return { status: 409, error: 'Only a paid and approved gift card can be marked as used.' }
  }
}
