
-- Password reset additions. The reset code is stored as a bcrypt hash rather
-- than plaintext: a 6-digit code has far too little entropy to be safe in a
-- column that could leak, so only the hash is ever persisted.
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "reset_code_hash" text;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "reset_expires_at" timestamptz;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "reset_attempts" integer NOT NULL DEFAULT 0;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "reset_last_sent_at" timestamptz;
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "password_changed_at" timestamptz;
