-- Manual application only. Review this additive change, then explicitly opt in:
-- SET dermaspace.apply_account_browser_preferences = 'on';
-- Run this file in that same SQL session. No application/runtime DDL.
-- The opt-in also prevents the generic migration runner applying it implicitly.
DO $$
BEGIN
  IF current_setting('dermaspace.apply_account_browser_preferences', true) IS DISTINCT FROM 'on' THEN
    RAISE NOTICE 'Skipped: manually SET dermaspace.apply_account_browser_preferences = on before applying';
    RETURN;
  END IF;
  ALTER TABLE user_preferences
    ADD COLUMN IF NOT EXISTS browser_preferences JSONB NOT NULL DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS cookie_consent JSONB;
END $$;
