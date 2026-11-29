import rateLimit from "express-rate-limit"

const WINDOW_MS = 15 * 60 * 1000

function limiter(max, message, { skipSuccessfulRequests = false, skipFailedRequests = false } = {}) {
  return rateLimit({
    windowMs: WINDOW_MS,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests,
    skipFailedRequests,
    message: { status: "error", message }
  })
}

// Repeated successful sign-ins must not consume the failed-attempt budget.
export const loginRateLimiter = limiter(5, "Too many sign-in attempts. Please try again in 15 minutes.", { skipSuccessfulRequests: true })
export const registerRateLimiter = limiter(5, "Too many accounts created from this address. Please try again later.")
export const googleAuthRateLimiter = limiter(20, "Too many sign-in attempts. Please try again shortly.", { skipSuccessfulRequests: true })

export const refreshRateLimiter = limiter(
  30,
  "Too many attempts. Please try again shortly."
)

// Upstream failures must not consume the user's retry budget.
export const scanRateLimiter = limiter(
  20,
  "Too many scans. Please wait a moment before trying again.",
  { skipFailedRequests: true }
)

// Pre-login onboarding needs public access; throttle instead of requiring auth.
export const calculationRateLimiter = limiter(
  30,
  "Too many calculations. Please try again shortly."
)

// Reset responses hide account existence; both success and failure must consume the budget.
export const passwordResetRequestRateLimiter = limiter(5, "Too many reset requests. Please try again in 15 minutes.")
export const passwordResetConfirmRateLimiter = limiter(10, "Too many attempts. Please try again in 15 minutes.")
