import { db } from "../config/db.js"


// A new code supersedes the previous cycle and its attempt budget.
export async function saveResetCode(userId, codeHash, expiresAt, sentAt) {
  return db.none(
    'UPDATE users SET reset_code_hash = $2, reset_expires_at = $3, reset_attempts = 0, reset_last_sent_at = $4 WHERE id = $1',
    [userId, codeHash, expiresAt, sentAt]
  )
}

export async function clearResetCode(userId, expectedHash) {
  return db.none(
    'UPDATE users SET reset_code_hash = NULL, reset_expires_at = NULL, reset_attempts = 0, reset_last_sent_at = NULL WHERE id = $1 AND reset_code_hash = $2',
    [userId, expectedHash]
  )
}

export async function reserveResetAttempt(userId, expectedHash, maxAttempts) {
  return db.result(
    'UPDATE users SET reset_attempts = reset_attempts + 1 WHERE id = $1 AND reset_code_hash = $2 AND reset_expires_at > now() AND reset_attempts < $3',
    [userId, expectedHash, maxAttempts]
  )
}

// Atomically change the password and consume the code; concurrent confirms cannot both succeed.
// rowCount 1 means consumed; 0 means mismatched, expired or already used.
export async function consumeResetCode(userId, expectedHash, newPasswordHash) {
  return db.result(
    'UPDATE users SET password = $2, password_changed_at = now(), session_version = session_version + 1, reset_code_hash = NULL, reset_expires_at = NULL, reset_attempts = 0, reset_last_sent_at = NULL WHERE id = $1 AND reset_code_hash = $3 AND reset_expires_at > now() RETURNING id',
    [userId, newPasswordHash, expectedHash]
  )
}

export async function findUserForPasswordReset(email) {
  return db.oneOrNone(
    'SELECT id, email, password, reset_code_hash, reset_expires_at, reset_attempts, reset_last_sent_at FROM users WHERE email = $1',
    [email]
  )
}
