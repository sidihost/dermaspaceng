-- OWNER-APPROVED MANUAL MIGRATION ONLY. Never required to browse the site.
-- Apply this file by itself, not all pending scripts. Recording starts OFF.
CREATE TABLE IF NOT EXISTS replay_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  enabled boolean NOT NULL DEFAULT false,
  retention_days integer NOT NULL DEFAULT 7 CHECK (retention_days BETWEEN 1 AND 30),
  daily_limit_mb integer NOT NULL DEFAULT 100 CHECK (daily_limit_mb BETWEEN 10 AND 1024),
  usage_day date NOT NULL DEFAULT ((now() AT TIME ZONE 'UTC')::date),
  daily_bytes bigint NOT NULL DEFAULT 0,
  daily_sessions integer NOT NULL DEFAULT 0,
  ingest_window_at timestamptz NOT NULL DEFAULT now(),
  ingest_attempts integer NOT NULL DEFAULT 0,
  last_cleanup_at timestamptz NOT NULL DEFAULT now(),
  updated_by varchar(36) REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO replay_settings (singleton) VALUES (true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS replay_sessions (
  id uuid PRIMARY KEY,
  upload_token_hash text NOT NULL,
  user_id varchar(36) REFERENCES users(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL DEFAULT now(),
  last_event_at timestamptz NOT NULL DEFAULT now(),
  entry_path varchar(180) NOT NULL,
  width integer NOT NULL CHECK (width BETWEEN 1 AND 4096),
  height integer NOT NULL CHECK (height BETWEEN 1 AND 4096),
  device text NOT NULL CHECK (device IN ('phone', 'desktop')),
  next_seq integer NOT NULL DEFAULT 0,
  first_event_ms double precision,
  last_event_ms double precision,
  duration_ms integer NOT NULL DEFAULT 0,
  page_count integer NOT NULL DEFAULT 0,
  event_count integer NOT NULL DEFAULT 0,
  raw_bytes integer NOT NULL DEFAULT 0,
  compressed_bytes integer NOT NULL DEFAULT 0,
  ingest_window_at timestamptz NOT NULL DEFAULT now(),
  ingest_attempts integer NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS replay_sessions_recent ON replay_sessions (started_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS replay_sessions_user_recent ON replay_sessions (user_id, started_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS replay_chunks (
  session_id uuid NOT NULL REFERENCES replay_sessions(id) ON DELETE CASCADE,
  seq integer NOT NULL CHECK (seq BETWEEN 0 AND 499),
  payload bytea NOT NULL CHECK (octet_length(payload) <= 196608),
  PRIMARY KEY (session_id, seq)
);

-- No pg_cron assumption or outside data sink. The application prunes hourly on
-- recording/admin traffic; /api/cron/session-replay-retention supports idle-site
-- daily cleanup through the site's existing scheduler. Expired rows are NEVER
-- returned even between cleanup runs. Neon backups follow the owner's plan.
