import { query } from './db'
import { getPolicyById, getPolicyDeliveryCounts } from './policy-store'
import { sendPolicyUpdateEmail } from './policy-email'

/**
 * Explicit admin-operated outbox. Claim just before each send, never whole batches.
 * A crashed / ambiguous send remains "sending" and is NOT automatically retried:
 * SMTP has no idempotency guarantee. Resume only touches untouched pending rows.
 */
export async function deliverPolicyBatch(id: string, limit = 10) {
  const version = await getPolicyById(id)
  if (!version || version.status !== 'published') throw new Error('Publish this policy before sending notices.')
  for (let i = 0; i < Math.min(Math.max(limit, 1), 10); i++) {
    const { rows } = await query<{ user_id: string; email: string; first_name: string }>(`
      WITH candidate AS (
        SELECT d.policy_id, d.user_id FROM policy_deliveries d
        WHERE d.policy_id = $1 AND d.state = 'pending'
        ORDER BY d.user_id FOR UPDATE SKIP LOCKED LIMIT 1
      )
      UPDATE policy_deliveries d SET state = CASE
          WHEN policy_user_active(to_jsonb(u)) AND policy_email_eligible(u.email) THEN 'sending' ELSE 'skipped' END,
        attempted_at = NOW()
      FROM candidate c, users u
      WHERE d.policy_id = c.policy_id AND d.user_id = c.user_id AND u.id = d.user_id
      RETURNING d.user_id, CASE WHEN d.state = 'sending' THEN u.email ELSE NULL END AS email, u.first_name`, [id])
    const recipient = rows[0]
    if (!recipient) break
    if (!recipient.email) continue
    try {
      const ok = await sendPolicyUpdateEmail({
        email: recipient.email, firstName: recipient.first_name, version: version.version,
        effectiveDate: version.effectiveDate, summary: version.summary,
        requireAcceptance: version.requireAcceptance, deliveryKey: `policy/${id}/${recipient.user_id}`,
      })
      await query(`UPDATE policy_deliveries SET state = $3, completed_at = NOW(), last_error = $4
        WHERE policy_id = $1 AND user_id = $2 AND state = 'sending'`, [
        id, recipient.user_id, ok ? 'sent' : 'failed',
        ok ? null : 'Transport did not confirm delivery. Review provider logs; not automatically retried.',
      ])
    } catch {
      // Do not turn an unacknowledged send into a resendable row.
      await query(`UPDATE policy_deliveries SET last_error = 'Delivery outcome uncertain. Review provider logs; not automatically retried.'
        WHERE policy_id = $1 AND user_id = $2 AND state = 'sending'`, [id, recipient.user_id])
    }
  }
  return getPolicyDeliveryCounts(id)
}
