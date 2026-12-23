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
    SELECT id, amount, design, design_name, occasion, font, font_name,
      recipient_name, recipient_email, recipient_phone, sender_name, sender_email,
      personal_message, delivery_method, delivery_date, status, payment_reference,
      payment_method, payment_status, invoice_number, recipient_notified_at, created_at,
      used_at
    FROM gift_card_requests
    WHERE id::text = ${trimmedId} AND user_id::text = ${String(user.id)}
    LIMIT 1
  `
  if (!rows[0]) return notFound
  return { status: 200, body: { request: { ...rows[0], amount: Number(rows[0].amount ?? 0) } } }
}
