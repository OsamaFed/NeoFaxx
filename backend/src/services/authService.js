import bcrypt from "bcrypt"
import jwt from "jsonwebtoken"
import { randomUUID, randomInt } from "crypto"
import { AppError } from "../utils/errors.js"
import { registerUserTransaction, findUserByEmail, findUserById, deleteUser, updateUserPassword, updateUserName, createGoogleUserWithGoalsTransaction, linkOAuthAccountVerified, findOAuthAccount, hasOAuthAccount, findUserByEmailExceptId, saveEmailChange, clearEmailChange, confirmEmailChange } from "../repositories/usersRepository.js"
import { sendEmailChangeCode } from "./mailService.js"
import { validateMacros } from "../utils/validation.js"
import { verifyGoogleToken } from "../repositories/googleAuthRepository.js"
import { revokeToken, rotateRefreshToken } from "../repositories/tokenRepository.js"
import { logger } from "../utils/logger.js"
import { clearUserCache, getOrSet } from "../utils/cache.js"

const DEFAULT_GOAL_CALORIES = 2000
const PROFILE_TTL_MS = 5 * 60 * 1000

// Hash of a discarded random value: unknown accounts must pay the same bcrypt cost.
const DECOY_PASSWORD_HASH = "$2b$10$RBvgEC6ndJ/iXgPIbr5lp.i0CaxaTSOCmqQzpBnFAjJHeh1RISYW6"

export async function changePasswordService(userId, { currentPassword, newPassword }) {
  if (!currentPassword || !newPassword) {
    throw new AppError("Both current and new passwords are required", 400)
  }

  const user = await findUserById(userId)

  if (!user) throw new AppError("User not found", 404)
  if (!user.password) {
    throw new AppError("This account uses Google sign-in and has no password to change", 400)
  }

  const isMatch = await bcrypt.compare(currentPassword, user.password)
  if (!isMatch) {
    throw new AppError("Incorrect current password", 401)
  }

  const newHashed = await bcrypt.hash(newPassword, 10)
  await updateUserPassword(userId, newHashed)
}

export async function deleteUserService(userId, { currentPassword, confirmEmail } = {}) {
  const user = await findUserById(userId)
  if (!user) {
    throw new AppError("User not found", 404)
  }

  if (user.password) {
    if (!currentPassword) {
      throw new AppError("Current password is required", 400)
    }
    const isMatch = await bcrypt.compare(currentPassword, user.password)
    if (!isMatch) {
      throw new AppError("Incorrect current password", 401)
    }
  } else {
    // Google-only accounts have no password to re-enter; re-typing the email
    // proves intent instead. Compared case-insensitively like login treats it.
    if (!confirmEmail || confirmEmail.toLowerCase().trim() !== user.email.toLowerCase()) {
      throw new AppError("Email confirmation does not match this account", 400)
    }
  }

  const result = await deleteUser(userId)
  if (result.rowCount === 0) {
    throw new AppError("User not found", 404)
  }
  clearUserCache(userId)
}

export async function updateNameService(userId, { newName }) {
  if (!newName || !newName.trim()) {
    throw new AppError("New name is required", 400)
  }
  const updated = await updateUserName(userId, newName.trim())
  clearUserCache(userId)
  return updated
}

export async function changeEmailService(userId, { newEmail }, sendCode = sendEmailChangeCode) {
  if (!newEmail) {
    throw new AppError("New email is required", 400)
  }

  const linkedAccount = await hasOAuthAccount(userId)
  if (linkedAccount) {
    throw new AppError("Cannot change email for accounts linked to Google sign-in", 400)
  }

  const cleanEmail = newEmail.toLowerCase().trim()

  const taken = await findUserByEmailExceptId(cleanEmail, userId)
  if (taken) {
    throw new AppError("Email address is already registered", 409)
  }

  const code = randomInt(1000000).toString().padStart(6, "0")
  const hash = await bcrypt.hash(code, 10)
  await saveEmailChange(userId, cleanEmail, hash)
  try {
    await sendCode({ to: cleanEmail, code })
  } catch (error) {
    await clearEmailChange(userId, hash)
    throw error
  }
  return { verificationRequired: true }
}

export async function confirmEmailChangeService(userId, { code }) {
  try {
    const updated = await confirmEmailChange(userId, hash => bcrypt.compare(code, hash))
    if (!updated) throw new AppError("Invalid or expired code", 400)
    clearUserCache(userId)
    return updated
  } catch (error) {
    if (error.code === "23505") throw new AppError("Email address is already registered", 409)
    throw error
  }
}

export async function loginWithGoogle(idToken, existingPassword) {
  if (!idToken) {
    throw new AppError("Google ID token is required", 400)
  }

  let payload
  try {
    payload = await verifyGoogleToken(idToken)
  } catch (error) {
    throw new AppError("Invalid or expired Google token", 401)
  }

  if (!payload.email_verified) {
    throw new AppError("Google email not verified", 401)
  }
  if (typeof payload.email !== "string" || !payload.email.trim()) {
    throw new AppError("Google email not verified", 401)
  }
  const cleanEmail = payload.email.trim().toLowerCase()

  const existingLink = await findOAuthAccount("google", payload.sub)

  let user
  let existingUser = null

  try {
    if (existingLink) {
      user = await findUserById(existingLink.user_id)
    } else {
      existingUser = await findUserByEmail(cleanEmail)

      if (existingUser) {
        if (!existingPassword) {
          throw new AppError("Enter your existing account password to link Google sign-in", 401, { code: "GOOGLE_LINK_PASSWORD_REQUIRED" })
        }
        if (!existingUser.password || !(await bcrypt.compare(existingPassword, existingUser.password))) {
          throw new AppError("Incorrect account password", 401, { code: "GOOGLE_LINK_PASSWORD_INVALID" })
        }
        const linked = await linkOAuthAccountVerified({ userId: existingUser.id, provider: "google", providerUserId: payload.sub, email: cleanEmail, passwordHash: existingUser.password })
        if (linked.rowCount !== 1) throw new AppError("Account changed. Please try again", 409)
        user = existingUser
      } else {
        const name = payload.name || cleanEmail.split("@")[0]
        const { newUser } = await createGoogleUserWithGoalsTransaction(
          name,
          cleanEmail,
          "google",
          payload.sub,
          DEFAULT_GOAL_CALORIES,
          0,
          0,
          0
        )
        user = newUser
      }
    }
  } catch (error) {
    if (error.code === "23505") {
      throw new AppError("Account conflict, please try again", 409)
    }
    throw error
  }

  const accessJti = randomUUID()
  const refreshJti = randomUUID()
  const version = user.session_version ?? 0
  const token = jwt.sign({ userId: user.id, jti: accessJti, type: "access", version }, process.env.JWT_SECRET, { expiresIn: "1h" })
  const refreshToken = jwt.sign({ userId: user.id, jti: refreshJti, version }, process.env.JWT_REFRESH_SECRET, { expiresIn: "7d" })

  const isNewUser = !existingLink && !existingUser

  return {
    token,
    refreshToken,
    user: { id: user.id, name: user.name, email: user.email },
    isNewUser,
  }
}

export async function registerService(body) {
  let { name, email, password, protein = 0, carbs = 0, fat = 0 } = body
  const calories = body.calories

  if (!name || !email || !password) {
    throw new AppError("Missing required fields", 400)
  }

  const cleanEmail = email.toLowerCase().trim()

  let validated = null
  if (calories !== undefined) {
    validated = validateMacros(calories, protein, carbs, fat)
  }

  const hashedPassword = await bcrypt.hash(password, 10)

  try {
    const { newUser, newGoal } = await registerUserTransaction(
      name,
      cleanEmail,
      hashedPassword,
      validated?.calories,
      validated?.protein,
      validated?.carbs,
      validated?.fat
    )

    const accessJti = randomUUID()
    const refreshJti = randomUUID()
    const token = jwt.sign({ userId: newUser.id, jti: accessJti, type: "access", version: 0 }, process.env.JWT_SECRET, { expiresIn: "1h" })
    const refreshToken = jwt.sign({ userId: newUser.id, jti: refreshJti, version: 0 }, process.env.JWT_REFRESH_SECRET, { expiresIn: "7d" })

    return { token, refreshToken, newUser, newGoal }
  } catch (error) {
    if (error.code === '23505') {
      // Do not reveal registered addresses through this unauthenticated endpoint.
      throw new AppError("Unable to create an account with these details", 409)
    }
    throw error
  }
}

export async function loginService(body) {
  const { email, password } = body
  if (!email || !password) {
    throw new AppError("Email and password are required", 400)
  }
  const cleanEmail = email.toLowerCase().trim()

  const user = await findUserByEmail(cleanEmail)

  // Compare even for unknown/passwordless accounts; avoid timing and message-based enumeration.
  const passwordMatch = await bcrypt.compare(password, user?.password ?? DECOY_PASSWORD_HASH)
  if (!user || !user.password || !passwordMatch) {
    throw new AppError("Invalid email or password", 401)
  }

  const accessJti = randomUUID()
  const refreshJti = randomUUID()
  const version = user.session_version ?? 0
  const token = jwt.sign({ userId: user.id, jti: accessJti, type: "access", version }, process.env.JWT_SECRET, { expiresIn: "1h" })
  const refreshToken = jwt.sign({ userId: user.id, jti: refreshJti, version }, process.env.JWT_REFRESH_SECRET, { expiresIn: "7d" })
  return { token, refreshToken, user: { id: user.id, name: user.name, email: user.email } }
}

export async function getProfileService(userId) {
  const profile = await getOrSet(userId, "profile", PROFILE_TTL_MS, async () => {
    const user = await findUserById(userId)
    if (!user) {
      throw new AppError("User profile not found", 404)
    }
    const { password, session_version, password_changed_at, ...rest } = user
    return { ...rest, hasPassword: password != null }
  })
  return profile
}

export async function refreshTokenService(refreshedToken) {
  if (!refreshedToken) {
    throw new AppError("Refresh token is required", 400)
  }

  // Only token verification errors become 401; database failures must not discard the session.
  let decoded
  try {
    decoded = jwt.verify(refreshedToken, process.env.JWT_REFRESH_SECRET)
  } catch {
    throw new AppError("Invalid or expired refresh token", 401)
  }

  // A signed refresh token always carries these; reject rather than passing a
  // missing jti/exp to the claim and turning it into a database error.
  if (!decoded.jti || !decoded.userId || typeof decoded.exp !== "number" || typeof decoded.iat !== "number" || (decoded.version !== undefined && (!Number.isInteger(decoded.version) || decoded.version < 0))) {
    throw new AppError("Invalid or expired refresh token", 401)
  }

  const user = await findUserById(decoded.userId)
  if (!user) {
    throw new AppError("User no longer exists", 401)
  }

  // Password changes invalidate older versions; legacy tokens fall back to password_changed_at.
  // Keep this check aligned with access-token auth middleware.
  if ((decoded.version ?? 0) !== (user.session_version ?? 0) || (decoded.version === undefined && user.password_changed_at && decoded.iat * 1000 <= new Date(user.password_changed_at).getTime())) {
    throw new AppError("Session ended. Please sign in again.", 401)
  }

  // Atomic rotation replays the winning pair to concurrent callers, never forking the session.
  // Null means revoked or outside the replay window.
  const rotated = await rotateRefreshToken(
    decoded.jti,
    new Date(decoded.exp * 1000),
    () => {
      const newAccessJti = randomUUID()
      const newRefreshJti = randomUUID()
      return {
        token: jwt.sign({ userId: decoded.userId, jti: newAccessJti, type: "access", version: decoded.version ?? 0 }, process.env.JWT_SECRET, { expiresIn: "1h" }),
        refreshToken: jwt.sign({ userId: decoded.userId, jti: newRefreshJti, version: decoded.version ?? 0 }, process.env.JWT_REFRESH_SECRET, { expiresIn: "7d" })
      }
    },
    { userId: decoded.userId, version: decoded.version ?? 0, legacy: decoded.version === undefined, iat: decoded.iat }
  )

  if (!rotated) {
    throw new AppError("Token has been revoked", 401)
  }

  return rotated
}

export async function logoutService(user, refreshToken) {
  if (user?.jti && user?.exp) {
    await revokeToken(user.jti, new Date(user.exp * 1000))
  }

  // Revoke refresh credentials too, but only the caller's: never allow forced logout of another user.
  if (refreshToken) {
    let decoded
    try {
      decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET)
    } catch {
      // An unverifiable or malformed refresh token has nothing to revoke.
      // Logout still succeeds; the access token above is already revoked.
    }
    if (decoded?.jti && decoded?.exp && decoded.userId === user?.userId) {
      await revokeToken(decoded.jti, new Date(decoded.exp * 1000))
    }
  }
}
