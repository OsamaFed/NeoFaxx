import { db } from "../config/db.js"
import { decryptToken, encryptToken } from "../utils/tokenCipher.js"

// jti -> expiresAt (ms). Never cache misses: revocations elsewhere must remain visible.
// Entries expire with the token, after which jwt.verify rejects it.
const revokedCache = new Map()

// Briefly replay the winning pair for parallel requests still carrying the consumed token.
export const REFRESH_REPLAY_TTL_MS = 60 * 1000

function isRevocationLive(expiresAt) {
  return expiresAt > Date.now()
}

function pruneRevocationCache() {
  const now = Date.now()
  for (const [jti, expiresAt] of revokedCache) {
    if (!isRevocationLive(expiresAt)) {
      revokedCache.delete(jti)
    }
  }
}

export async function revokeToken(jti, expiresAt) {
  await db.none(
    'INSERT INTO revoked_tokens (jti, expires_at) VALUES ($1, $2) ON CONFLICT DO NOTHING',
    [jti, expiresAt]
  )
  pruneRevocationCache()
  if (isRevocationLive(expiresAt.getTime())) {
    revokedCache.set(jti, expiresAt.getTime());
  }
}

// Atomic claim and replay insert share a transaction: losers receive the winning pair,
// not a fork or 401; rollback lets another caller claim. Replay tokens are encrypted at rest.
// `mint` must be synchronous to keep the row lock brief.
export async function rotateRefreshToken(jti, expiresAt, mint, session) {
  const result = await db.tx(async (t) => {
    if (session) {
      // Serialize the version check with password updates/resets. The lock is
      // held through the rotation commit, including replay of an older pair.
      const user = await t.oneOrNone('SELECT session_version, password_changed_at FROM users WHERE id = $1 FOR UPDATE', [session.userId])
      if (!user || (user.session_version ?? 0) !== session.version ||
          (session.legacy && user.password_changed_at && session.iat * 1000 <= new Date(user.password_changed_at).getTime())) return null
    }
    const claimed = await t.oneOrNone(
      `INSERT INTO revoked_tokens (jti, expires_at)
       VALUES ($1, $2)
       ON CONFLICT (jti) DO NOTHING
       RETURNING jti`,
      [jti, expiresAt]
    )

    if (!claimed) {
      const replay = await t.oneOrNone(
        `SELECT token, refresh_token
         FROM refresh_rotations
         WHERE jti = $1 AND expires_at > now()`,
        [jti]
      )
      if (!replay) return null
      return {
        claimed: false,
        // Decryption failures are 5xx, not evidence of an ended session requiring cookie removal.
        tokens: {
          token: decryptToken(replay.token, jti),
          refreshToken: decryptToken(replay.refresh_token, jti)
        }
      }
    }

    const tokens = mint()
    // Use the cleanup job's database clock so application clock skew cannot expire a new row.
    await t.none(
      `INSERT INTO refresh_rotations (jti, token, refresh_token, expires_at)
       VALUES ($1, $2, $3, now() + ($4::int * interval '1 millisecond'))`,
      [jti, encryptToken(tokens.token, jti), encryptToken(tokens.refreshToken, jti), REFRESH_REPLAY_TTL_MS]
    )
    return { claimed: true, tokens }
  })

  if (!result) return null

  // Cache only after commit; rollback must not leave a false revocation.
  if (result.claimed && isRevocationLive(expiresAt.getTime())) {
    pruneRevocationCache()
    revokedCache.set(jti, expiresAt.getTime())
  }

  return result.tokens
}

export async function isTokenRevoked(jti) {
  const cached = revokedCache.get(jti)
  if (cached !== undefined) {
    if (isRevocationLive(cached)) {
      return true
    }
    revokedCache.delete(jti)
  }

  const result = await db.oneOrNone(
    'SELECT expires_at FROM revoked_tokens WHERE jti = $1',
    [jti]
  )
  if (result) {
    const expiresAt = new Date(result.expires_at).getTime()
    if (isRevocationLive(expiresAt)) {
      revokedCache.set(jti, expiresAt)
    }
    return true
  }
  return false
}

// Expired tokens are rejected by jwt.verify; retaining their revocations only grows the table.
export async function deleteExpiredRevokedTokens() {
  return db.result('DELETE FROM revoked_tokens WHERE expires_at < now()')
}

// Purge replay rows using the same database clock that set their grace-period expiry.
export async function deleteExpiredRefreshRotations() {
  return db.result('DELETE FROM refresh_rotations WHERE expires_at < now()')
}
