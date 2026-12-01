-- Existing tokens have no version claim and are treated as version zero.
ALTER TABLE users ADD COLUMN IF NOT EXISTS session_version integer NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS email_change_requests (
  user_id integer PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  new_email text NOT NULL,
  code_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0
);
