-- Gift cards: record when, by whom and where a card was used at reception.
-- Additive and safe to re-run. Existing cards stay unused (NULL).
-- The app runs the same statements in ensureGiftCardSchema (lib/gift-cards.ts).
ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ;
ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS used_by TEXT;
ALTER TABLE gift_card_requests ADD COLUMN IF NOT EXISTS used_location VARCHAR(120);
