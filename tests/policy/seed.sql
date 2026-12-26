-- THROWAWAY ONLY. Called by the local harness, never the migration runner.
CREATE TABLE users (
  id VARCHAR(36) PRIMARY KEY, email VARCHAR(255) UNIQUE NOT NULL,
  first_name TEXT NOT NULL, last_name TEXT NOT NULL, password_hash TEXT NOT NULL DEFAULT 'unused-fixture',
  role TEXT NOT NULL DEFAULT 'user', is_super_admin BOOLEAN DEFAULT FALSE, is_active BOOLEAN DEFAULT TRUE,
  deleted_at TIMESTAMPTZ, phone TEXT, username TEXT, email_verified BOOLEAN DEFAULT TRUE,
  must_change_password BOOLEAN DEFAULT FALSE, profile_complete BOOLEAN DEFAULT TRUE,
  avatar_url TEXT, legal_accepted_version TEXT DEFAULT '2026-04-26', legal_accepted_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(), updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE sessions (
  id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(36) REFERENCES users(id), expires_at TIMESTAMPTZ NOT NULL,
  device_info TEXT, ip_address TEXT, created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE TABLE user_preferences (
  user_id VARCHAR(36) PRIMARY KEY REFERENCES users(id), welcome_dismissed BOOLEAN DEFAULT TRUE,
  avatar_intro_dismissed BOOLEAN DEFAULT TRUE, notifications BOOLEAN DEFAULT TRUE
);
CREATE TABLE app_settings (key TEXT PRIMARY KEY, value JSONB);
-- Existing application toggle: keep visual policy proof free of unrelated
-- seasonal toast/confetti while preserving the actual shared application UI.
INSERT INTO app_settings(key,value) VALUES
  ('christmas_animation','{"enabled":false,"intensity":"gentle"}'::jsonb);
INSERT INTO users (id,email,first_name,last_name,role,is_super_admin,username) VALUES
  ('00000000-0000-0000-0000-000000000001','policy-admin@dermaspaceng.com','Policy','Admin','admin',TRUE,'policy-admin'),
  ('00000000-0000-0000-0000-000000000002','policy-member@dermaspaceng.com','Amina','Fixture','user',FALSE,'policy-member'),
  ('00000000-0000-0000-0000-000000000003','policy-staff@dermaspaceng.com','Staff','Fixture','staff',FALSE,'policy-staff'),
  ('00000000-0000-0000-0000-000000000004','policy-ordinary@dermaspaceng.com','Ordinary','Admin','admin',FALSE,'policy-ordinary');
INSERT INTO users (id,email,first_name,last_name,is_active) VALUES
  ('00000000-0000-0000-0000-000000000005','policy-suspended@dermaspaceng.com','Suspended','Fixture',FALSE),
  ('00000000-0000-0000-0000-000000000006','pending+fixture@dermaspaceng.invalid','Pending','Fixture',TRUE),
  ('00000000-0000-0000-0000-000000000007','x_fixture@users.dermaspaceng.com','Social','Fixture',TRUE);
INSERT INTO users (id,email,first_name,last_name,deleted_at) VALUES
  ('00000000-0000-0000-0000-000000000008','deleted+fixture@dermaspace.local','Deleted','Fixture',NOW());
INSERT INTO user_preferences (user_id) SELECT id FROM users;
INSERT INTO sessions (id,user_id,expires_at) VALUES
  ('fixture-admin-session','00000000-0000-0000-0000-000000000001',NOW()+INTERVAL '1 day'),
  ('fixture-member-session','00000000-0000-0000-0000-000000000002',NOW()+INTERVAL '1 day'),
  ('fixture-staff-session','00000000-0000-0000-0000-000000000003',NOW()+INTERVAL '1 day'),
  ('fixture-ordinary-session','00000000-0000-0000-0000-000000000004',NOW()+INTERVAL '1 day');
