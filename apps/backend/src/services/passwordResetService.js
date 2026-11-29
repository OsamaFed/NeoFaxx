import { randomInt } from "crypto"
import bcrypt from "bcrypt"
import { AppError } from "../utils/errors.js"
import { logger } from "../utils/logger.js"
import { clearUserCache } from "../utils/cache.js"
import { findUserForPasswordReset, saveResetCode, clearResetCode, reserveResetAttempt, consumeResetCode } from "../repositories/passwordResetRepository.js"
import { sendPasswordResetCode } from "./mailService.js"

const MAX_ATTEMPTS = 5
const CODE_TTL_MS = 10 * 60 * 1000
const RESEND_INTERVAL_MS = 60 * 1000

// Return userId only after delivery; unknown/passwordless accounts and throttled requests stay silent.
export async function requestPasswordResetService({ email, sendCode = sendPasswordResetCode }) {
  const cleanEmail = (email || "").toLowerCase().trim()

  // Use cryptographic randomness and pay bcrypt cost even for unknown accounts to reduce timing leaks.
  const code = randomInt(0, 1000000).toString().padStart(6, "0")
  const codeHash = await bcrypt.hash(code, 10)

  const user = await findUserForPasswordReset(cleanEmail)

  // Same generic path for every skip reason so the response cannot be used to
  // probe which emails hold accounts or whether the mail provider is healthy.
  if (!user || !user.password) {
    return
  }

  const lastSentAt = user.reset_last_sent_at ? new Date(user.reset_last_sent_at).getTime() : 0
  if (Date.now() - lastSentAt < RESEND_INTERVAL_MS) {
    return
  }

  await saveResetCode(user.id, codeHash, new Date(Date.now() + CODE_TTL_MS), new Date())

  let mailSent = false
  try {
    await sendCode({ to: user.email, code })
    mailSent = true
  } catch (error) {
    // A provider outage must not become an account-existence oracle, so the
    // failure is logged (message only, never the code) and swallowed: the caller
    // answers the same uniform success either way.
    logger.error("Password reset code email failed", { message: error instanceof Error ? error.message : "unknown error" })
    await clearResetCode(user.id, codeHash)
  }

  return mailSent ? user.id : undefined
}

export async function confirmPasswordResetService({ email, code, newPassword }) {
  const cleanEmail = (email || "").toLowerCase().trim()
  const user = await findUserForPasswordReset(cleanEmail)

  // Use the same failure message to avoid an account-existence oracle.
  if (
    !user ||
    !user.reset_code_hash ||
    !user.reset_expires_at ||
    new Date(user.reset_expires_at).getTime() < Date.now() ||
    (user.reset_attempts ?? 0) >= MAX_ATTEMPTS
  ) {
    if (user && (user.reset_attempts ?? 0) >= MAX_ATTEMPTS) {
      await clearResetCode(user.id, user.reset_code_hash)
    }
    throw new AppError("Invalid or expired code", 400)
  }

  // Reserve the attempt before the expensive comparison. A concurrent burst
  // cannot all observe the same remaining budget and try in parallel.
  const attempt = await reserveResetAttempt(user.id, user.reset_code_hash, MAX_ATTEMPTS)
  if (attempt.rowCount !== 1 || !(await bcrypt.compare(code, user.reset_code_hash))) {
    throw new AppError("Invalid or expired code", 400)
  }

  const newHashedPassword = await bcrypt.hash(newPassword, 10)
  const result = await consumeResetCode(user.id, user.reset_code_hash, newHashedPassword)
  // rowCount 0 means the code lost the atomic race / expired between the lookup
  // and the update; treat it as the same invalid attempt.
  if (!result || result.rowCount !== 1) {
    throw new AppError("Invalid or expired code", 400)
  }

  // Invalidate cached hasPassword and profile data after reset.
  clearUserCache(user.id)
  return user.id
}
