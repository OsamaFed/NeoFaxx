import { createHmac } from "node:crypto"

// OpenRouter uses session_id as the sticky-routing key. Reuse the authenticated
// access token's jti (scoped by user id) instead of inventing a per-request ID:
// every scan a user makes with the same access token belongs to one session,
// while different users or sign-in sessions cannot share a routing key.
export function createScanSessionId(user) {
  const userId = user?.userId
  const jti = user?.jti
  const secret = process.env.JWT_SECRET

  if ((typeof userId !== "string" && typeof userId !== "number") ||
      typeof jti !== "string" || jti.length === 0 || !secret) {
    return null
  }

  return createHmac("sha256", secret)
    .update(`neofax:scan-session:${userId}:${jti}`)
    .digest("hex")
}

export function normalizeSessionId(value) {
  return typeof value === "string" && value.length > 0 && value.length <= 256 ? value : null
}
