-- Blocked visitors: countries and IP addresses an admin has blocked.
-- Run once in the intended database. Additive, and safe to run again: the
-- starting countries are added only when the table is first created, so a
-- second run never brings back a country an admin has unblocked.
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.access_blocks') IS NULL THEN
    CREATE TABLE public.access_blocks (
      id         BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      kind       TEXT NOT NULL CHECK (kind IN ('country', 'ip')),
      value      TEXT NOT NULL CHECK (length(value) BETWEEN 2 AND 64),
      note       TEXT CHECK (length(note) <= 200),
      created_by VARCHAR(36) REFERENCES public.users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (kind, value),
      CHECK (kind <> 'country' OR value ~ '^[A-Z]{2}$')
    );

    -- The countries lib/geo-blocking.ts already blocked before this table existed.
    INSERT INTO public.access_blocks (kind, value)
    SELECT 'country', code
    FROM unnest(ARRAY[
      'BD','IN','PK','NP','LK','VN','ID','PH','KH','MM','RU',
      'BY','CN','KP','IR','SY','UA','RO','BG','MD','KZ','UZ'
    ]) AS code;
  END IF;
END $$;
COMMIT;
