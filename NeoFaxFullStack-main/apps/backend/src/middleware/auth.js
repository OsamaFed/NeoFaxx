import "../config/env.js"
import jwt from "jsonwebtoken"
import { isTokenRevoked } from "../repositories/tokenRepository.js"
import { findUserById } from "../repositories/usersRepository.js"

export async function authenticateToken(req, res, next) {
  const authHeader = req.headers.authorization

  const [scheme, token] = authHeader ? authHeader.split(" ") : []

  if (!token || scheme.toLowerCase() !== "bearer") {
    return res.status(401).json({
      status: "error",
      message: "Authorization token required"
    })
  }

  let decoded
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET)
  } catch {
    return res.status(401).json({ status: "error", message: "Invalid or expired token" })
  }

  try {

    // Access and scan tokens share a secret; enforce type to prevent credential substitution.
    if (decoded.type !== "access") {
      return res.status(401).json({
        status: "error",
        message: "Invalid or expired token"
      })
    }

    if (!decoded.userId || (decoded.version !== undefined && (!Number.isInteger(decoded.version) || decoded.version < 0))) {
      return res.status(401).json({ status: "error", message: "Invalid or expired token" })
    }

    const user = await findUserById(decoded.userId)
    if (!user || (user.session_version ?? 0) !== (decoded.version ?? 0) ||
        (decoded.version === undefined && user.password_changed_at && (typeof decoded.iat !== "number" || decoded.iat * 1000 <= new Date(user.password_changed_at).getTime()))) {
      return res.status(401).json({ status: "error", message: "Session ended. Please sign in again." })
    }

    if (await isTokenRevoked(decoded.jti)) {
      return res.status(401).json({
        status: "error",
        message: "Token has been revoked"
      })
    }

    req.user = decoded
    next()
  } catch (error) {
    return next(error)
  }
}
