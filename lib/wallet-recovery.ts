import { query } from './db'
import type { Transaction } from './wallet'

/** Commit the recovery claim, debit and durable payment record together.
 * A rollback leaves the link usable; a committed retry cannot debit again.
 */
export async function recoverWalletPayment(
  token: string,
  userId: string | number,
): Promise<Transaction | null> {
  const result = await query<Transaction>(
    `WITH recovery AS MATERIALIZED (
       SELECT id, user_id, amount, payment_type, item_details, recovery_token
         FROM abandoned_payments
        WHERE recovery_token = $1 AND user_id = $2
          AND recovered = false AND expires_at > NOW()
          AND amount >= 100 AND payment_type <> 'wallet_funding'
        FOR UPDATE
     ), debited AS (
       UPDATE wallets w
          SET balance = COALESCE(w.balance, 0) - r.amount, updated_at = NOW()
         FROM recovery r
        WHERE w.user_id = r.user_id AND COALESCE(w.balance, 0) >= r.amount
       RETURNING w.id
     ), ins AS (
       INSERT INTO transactions (
         user_id, wallet_id, type, amount, currency, status,
         payment_method, reference, description, metadata
       )
       SELECT r.user_id, d.id, 'debit', r.amount, 'NGN', 'completed',
              'wallet', 'RCV_WALLET_' || r.id::text,
              COALESCE(NULLIF(BTRIM(r.item_details->>'description'), ''),
                       'Recovered ' || r.payment_type || ' payment'),
              COALESCE(r.item_details, '{}'::jsonb) || jsonb_build_object(
                'type', r.payment_type, 'item_type', r.payment_type,
                'recovery_token', r.recovery_token)
         FROM recovery r CROSS JOIN debited d
       RETURNING *, reference AS payment_reference
     ), claimed AS (
       UPDATE abandoned_payments ap
          SET recovered = true, transaction_id = i.id
         FROM recovery r CROSS JOIN ins i
        WHERE ap.id = r.id
       RETURNING ap.id
     )
     SELECT i.* FROM ins i WHERE EXISTS (SELECT 1 FROM claimed)`,
    [token, userId],
  )
  return result.rows[0] ?? null
}
