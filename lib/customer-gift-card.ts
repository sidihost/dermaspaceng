/** Read-only buyer lookup. The owner predicate belongs in SQL, not in the UI. */
export interface GiftCardBuyer {
  id: string | number
}

type Sql = (strings: TemplateStringsArray, ...values: unknown[]) => PromiseLike<Record<string, unknown>[]>

export async function getCustomerGiftCard(
  user: GiftCardBuyer | null,
  id: string,
  sql: Sql,
) {
  if (!user) return { status: 401, body: { error: 'Unauthorized' } }
  const trimmedId = id.trim()
  const notFound = { status: 404, body: { error: 'Gift card not found' } }
  if (!/^\d{1,10}$|^[a-zA-Z0-9_-]{4,64}$/.test(trimmedId)) return notFound
  // Explicit public fields only. Never expose notes, assignment, redemption codes
  // or who marked the card as used and where: the buyer sees only the date.
  const rows = await sql`
    WITH gcr AS (
      SELECT id, user_id, amount, design, design_name, occasion, font, font_name,
        recipient_name, recipient_email, recipient_phone, sender_name, sender_email,
        personal_message, delivery_method, delivery_date, status, payment_reference,
        payment_method, payment_status, invoice_number, recipient_notified_at, created_at,
        used_at
      FROM gift_card_requests
      WHERE id::text = ${trimmedId} AND user_id::text = ${String(user.id)}
      LIMIT 1
    )
    SELECT gcr.id, gcr.amount, gcr.design, gcr.design_name, gcr.occasion, gcr.font, gcr.font_name,
      gcr.recipient_name, gcr.recipient_email, gcr.recipient_phone, gcr.sender_name, gcr.sender_email,
      gcr.personal_message, gcr.delivery_method, gcr.delivery_date, gcr.status, gcr.payment_reference,
      gcr.payment_method, gcr.payment_status, gcr.invoice_number, gcr.recipient_notified_at, gcr.created_at,
      gcr.used_at,
      su.avatar_url AS sender_avatar_url,
      su.role AS sender_role,
      su.gender AS sender_gender,
      ru.avatar_url AS recipient_avatar_url,
      ru.role AS recipient_role,
      ru.gender AS recipient_gender
    FROM gcr
    LEFT JOIN LATERAL (
      SELECT avatar_url, role, gender
      FROM users
      WHERE (gcr.user_id IS NOT NULL AND CAST(id AS TEXT) = CAST(gcr.user_id AS TEXT))
         OR (gcr.sender_email IS NOT NULL AND TRIM(LOWER(email)) = TRIM(LOWER(gcr.sender_email)))
      ORDER BY
        CASE WHEN gcr.user_id IS NOT NULL AND CAST(id AS TEXT) = CAST(gcr.user_id AS TEXT) THEN 0 ELSE 1 END,
        CASE WHEN avatar_url IS NOT NULL AND TRIM(avatar_url) <> '' THEN 0 ELSE 1 END
      LIMIT 1
    ) su ON TRUE
    LEFT JOIN LATERAL (
      SELECT avatar_url, role, gender
      FROM users
      WHERE gcr.recipient_email IS NOT NULL
        AND TRIM(LOWER(email)) = TRIM(LOWER(gcr.recipient_email))
      ORDER BY
        CASE WHEN avatar_url IS NOT NULL AND TRIM(avatar_url) <> '' THEN 0 ELSE 1 END
      LIMIT 1
    ) ru ON TRUE
  `
  if (!rows[0]) return notFound
  return { status: 200, body: { request: { ...rows[0], amount: Number(rows[0].amount ?? 0) } } }
}
