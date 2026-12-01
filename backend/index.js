import "./src/config/env.js"
import express from "express"
import { initDatabase } from "./src/config/db.js"
import { securityMiddleware } from "./src/middleware/security.js"
import { errorHandler } from "./src/middleware/errorHandler.js"
import { requestLogger } from "./src/middleware/requestLogger.js"
import { logger } from "./src/utils/logger.js"
import authRoutes from "./src/routes/authRoutes.js"
import mealRoutes from "./src/routes/mealRoutes.js"
import goalRoutes from "./src/routes/goalRoutes.js"
import foodRoutes from "./src/routes/foodRoutes.js"
import recipeRoutes from "./src/routes/recipeRoutes.js"
import { deleteExpiredRefreshRotations, deleteExpiredRevokedTokens } from "./src/repositories/tokenRepository.js"
import { validateTokenReplayKey } from "./src/utils/tokenCipher.js"
import { validateMailConfig } from "./src/services/mailService.js"
import { parseTrustProxy } from "./src/config/trustProxy.js"

// Fail at startup; shared secrets would let access tokens verify as refresh tokens.

for (const secretName of ["JWT_SECRET", "JWT_REFRESH_SECRET"]) {
  if (!process.env[secretName]) {
    throw new Error(`${secretName} must be set`)
  }
}
if (process.env.JWT_SECRET === process.env.JWT_REFRESH_SECRET) {
  throw new Error("JWT_SECRET and JWT_REFRESH_SECRET must be different values")
}

// Validate the separate bearer-credential encryption key before serving traffic.
validateTokenReplayKey()

// Fail before serving traffic; console mail would expose production reset codes.
validateMailConfig()

const app = express()
app.disable("x-powered-by")
const port = Number(process.env.PORT ?? 8080)

// TRUST_PROXY is deployment-specific. A hop count is safe only when the app
// cannot be reached around that exact proxy chain and each hop sanitizes/appends
// forwarding headers. Use false/0 for direct connections without a proxy.
app.set("trust proxy", parseTrustProxy())

app.get("/healthz", (req, res) => {
  res.status(200).send("ok")
})

app.use(express.json({ limit: "10mb" }))
app.use(requestLogger)
securityMiddleware(app)

// Liveness excludes the database so slow Postgres does not look like a dead process.
app.get("/health", (req, res) => {
  res.json({ status: "ok" })
})

// Do not await: the listener must open even while Postgres is cold or unavailable.
initDatabase().catch((error) => {
  logger.error("Database initialization failed", { message: error.message })
})

app.get("/", (req, res) => {
  res.json({
    status: "success",
    message: "NeoFax API v1.0",
    timestamp: new Date()
  })
})

app.use("/api/auth", authRoutes)
app.use("/api/meals", mealRoutes)
app.use("/api/recipes", recipeRoutes)
app.use("/api/goals", goalRoutes)
app.use("/api/barcode", foodRoutes)

app.use((req, res) => {
  res.status(404).json({
    status: "error",
    message: "Route not found"
  })
})

app.use(errorHandler)

app.listen(port, () => {
  logger.info(`Server running on port ${port}`)
})

const REVOKED_TOKEN_CLEANUP_INTERVAL_MS = 60 * 60 * 1000

async function purgeExpiredRevokedTokens() {
  try {
    const result = await deleteExpiredRevokedTokens()
    if (result.rowCount > 0) {
      logger.info("Purged expired revoked tokens", { count: result.rowCount })
    }
    await deleteExpiredRefreshRotations()
  } catch (error) {
    logger.error("Failed to purge expired revoked tokens", error.message)
  }
}

purgeExpiredRevokedTokens()
const revokedTokenCleanupTimer = setInterval(
  purgeExpiredRevokedTokens,
  REVOKED_TOKEN_CLEANUP_INTERVAL_MS
)
revokedTokenCleanupTimer.unref()

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    clearInterval(revokedTokenCleanupTimer)
    process.exit(0)
  })
}
