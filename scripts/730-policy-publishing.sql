-- Run once in the intended database BEFORE enabling policy publishing.
-- Additive and re-runnable; no email is sent by this script.
-- Precondition: users and user_notifications exist (002 and 028).
-- Never run against an unconfirmed DATABASE_URL. Back up production first.
BEGIN;
DO $$ BEGIN
  IF to_regclass('public.users') IS NULL THEN
    RAISE EXCEPTION 'Missing users table. Apply the existing users migrations first.';
  END IF;
  IF to_regclass('public.user_notifications') IS NULL THEN
    RAISE EXCEPTION 'Missing user_notifications. Apply scripts/028-user-notifications.sql first.';
  END IF;
END $$;

ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS action_url TEXT;
ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS audience VARCHAR(16) NOT NULL DEFAULT 'customer';
ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS priority VARCHAR(16) NOT NULL DEFAULT 'normal';
ALTER TABLE user_notifications ADD COLUMN IF NOT EXISTS broadcast_id VARCHAR(64);

CREATE SEQUENCE IF NOT EXISTS policy_publication_seq;
CREATE TABLE IF NOT EXISTS policy_versions (
  id TEXT PRIMARY KEY,
  version TEXT NOT NULL UNIQUE,
  revision INTEGER NOT NULL DEFAULT 1 CHECK (revision > 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  documents JSONB NOT NULL CHECK (jsonb_typeof(documents) = 'array' AND jsonb_array_length(documents) = 3),
  summary TEXT NOT NULL CHECK (length(summary) BETWEEN 1 AND 4000),
  effective_date DATE NOT NULL,
  require_acceptance BOOLEAN NOT NULL DEFAULT TRUE,
  created_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  published_by VARCHAR(36) REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at TIMESTAMPTZ,
  publication_number BIGINT UNIQUE,
  CHECK ((status = 'draft' AND published_at IS NULL AND publication_number IS NULL)
      OR (status = 'published' AND published_at IS NOT NULL AND publication_number IS NOT NULL))
);
CREATE TABLE IF NOT EXISTS policy_deliveries (
  policy_id TEXT NOT NULL REFERENCES policy_versions(id),
  user_id VARCHAR(36) NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','sending','sent','failed','skipped')),
  attempted_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  last_error TEXT,
  PRIMARY KEY (policy_id, user_id)
);
CREATE INDEX IF NOT EXISTS policy_deliveries_pending ON policy_deliveries(policy_id, user_id) WHERE state = 'pending';

-- Published content is immutable. Nullable actor FKs may be cleared on account deletion.
CREATE OR REPLACE FUNCTION protect_published_policy() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.status = 'published' THEN
    IF TG_OP = 'DELETE' THEN
      RAISE EXCEPTION 'Published policies cannot be deleted.';
    END IF;
    IF (to_jsonb(NEW) - 'created_by' - 'published_by') IS DISTINCT FROM
       (to_jsonb(OLD) - 'created_by' - 'published_by') THEN
      RAISE EXCEPTION 'Published policies cannot be edited. Create a new draft.';
    END IF;
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS policy_immutable ON policy_versions;
CREATE TRIGGER policy_immutable BEFORE UPDATE OR DELETE ON policy_versions
  FOR EACH ROW EXECUTE FUNCTION protect_published_policy();

-- to_jsonb avoids assuming optional legacy users columns have all been applied.
CREATE OR REPLACE FUNCTION policy_user_active(u JSONB) RETURNS BOOLEAN
  LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE(u->>'is_active', 'true') <> 'false' AND u->>'deleted_at' IS NULL
$$;
CREATE OR REPLACE FUNCTION policy_email_eligible(address TEXT) RETURNS BOOLEAN
  LANGUAGE sql IMMUTABLE AS $$
  SELECT COALESCE(length(address) <= 254
    AND address ~ '^[A-Za-z0-9._%+!-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,63}$'
    AND split_part(lower(address), '@', 2) !~ '(^|\.)(local|localhost|invalid|test|example\.com|example\.net|example\.org)$'
    AND lower(address) NOT LIKE 'deleted+%', FALSE)
    AND address !~* '^x_[^@]+@users\.dermaspaceng\.com$'
$$;

-- One atomic operation: audience check, publication, durable outbox and EVERY
-- active account's in-app notice. Newsletter / marketing preferences are irrelevant.
CREATE OR REPLACE FUNCTION publish_policy(draft_id TEXT, expected_revision INTEGER,
  expected_audience INTEGER, actor_id VARCHAR) RETURNS VOID LANGUAGE plpgsql AS $$
DECLARE draft policy_versions%ROWTYPE; audience INTEGER;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('dermaspace-policy-publication'));
  SELECT * INTO draft FROM policy_versions WHERE id = draft_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Policy not found.'; END IF;
  -- Repeating a successful publish is a no-op, not a second fan-out.
  IF draft.status = 'published' THEN RETURN; END IF;
  IF draft.revision <> expected_revision THEN
    RAISE EXCEPTION 'This draft changed. Reload and review before publishing.';
  END IF;
  -- Keep the displayed count and the actual recipient snapshot identical, even
  -- if a registration, suspension or account deletion races this short transaction.
  LOCK TABLE users IN SHARE MODE;
  IF NOT EXISTS (SELECT 1 FROM users u WHERE u.id = actor_id AND
    to_jsonb(u)->>'role' = 'admin' AND to_jsonb(u)->>'is_super_admin' = 'true'
    AND policy_user_active(to_jsonb(u))) THEN
    RAISE EXCEPTION 'Super admin required.';
  END IF;
  SELECT COUNT(*) INTO audience FROM users u
    WHERE policy_user_active(to_jsonb(u)) AND policy_email_eligible(u.email);
  IF audience <> expected_audience THEN
    RAISE EXCEPTION 'The audience changed. Reload and confirm the new email count.';
  END IF;
  UPDATE policy_versions SET status = 'published', published_at = NOW(),
    updated_at = NOW(), published_by = actor_id,
    publication_number = nextval('policy_publication_seq') WHERE id = draft_id;
  INSERT INTO policy_deliveries (policy_id, user_id, state)
    SELECT draft_id, u.id, CASE WHEN policy_email_eligible(u.email) THEN 'pending' ELSE 'skipped' END
    FROM users u WHERE policy_user_active(to_jsonb(u))
    ON CONFLICT DO NOTHING;
  -- Do not use the generic notify helper: its best-effort insert would hide
  -- failures and permit publication without in-app notice.
  -- reference_id is intentionally NULL: legacy schemas make it INTEGER.
  INSERT INTO user_notifications (id, user_id, title, message, type,
    action_url, audience, priority)
    SELECT gen_random_uuid(), u.id, 'Our policies, updated',
      draft.summary || E'\nEffective ' || to_char(draft.effective_date, 'FMDD Mon YYYY') || '. ' ||
        CASE WHEN draft.require_acceptance THEN 'Please review and accept the updated policies.'
          ELSE 'Please review what changed. No action is required.' END,
      'announcement', '/terms?version=' || draft.version, 'customer', 'high'
    FROM users u WHERE policy_user_active(to_jsonb(u));
END $$;
COMMIT;

SELECT 'Policy tables ready. No policy published and no mail sent.' AS result;
