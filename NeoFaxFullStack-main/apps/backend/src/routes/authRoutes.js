import { Router } from "express"
import { authenticateToken } from "../middleware/auth.js"
import { validateBody } from "../middleware/validate.js"
import { registerRateLimiter, loginRateLimiter, googleAuthRateLimiter, refreshRateLimiter, passwordResetRequestRateLimiter, passwordResetConfirmRateLimiter } from "../middleware/rateLimiters.js"
import {
  registerSchema,
  loginSchema,
  googleSchema,
  changePasswordSchema,
  changeEmailSchema,
  confirmEmailChangeSchema,
  updateNameSchema,
  refreshTokenSchema,
  logoutSchema,
  deleteAccountSchema,
  passwordResetRequestSchema,
  passwordResetConfirmSchema
} from "../schemas/authSchemas.js"
import {
  registerHandler,
  loginHandler,
  logoutHandler,
  getProfileHandler,
  refreshHandler,
  googleHandler,
  changePasswordHandler,
  changeEmailHandler,
  confirmEmailChangeHandler,
  updateNameHandler,
  deleteAccountHandler,
  requestPasswordResetHandler,
  confirmPasswordResetHandler
} from "../controllers/authController.js"

const router = Router()

router.post("/register", registerRateLimiter, validateBody(registerSchema), registerHandler)
router.post("/login", loginRateLimiter, validateBody(loginSchema), loginHandler)
router.post("/google", googleAuthRateLimiter, validateBody(googleSchema), googleHandler)
router.post("/logout", authenticateToken, validateBody(logoutSchema), logoutHandler)
router.post("/refresh", refreshRateLimiter, validateBody(refreshTokenSchema), refreshHandler)
router.get("/me", authenticateToken, getProfileHandler)
router.patch("/change-password", authenticateToken, validateBody(changePasswordSchema), changePasswordHandler)
router.patch("/change-email", authenticateToken, passwordResetRequestRateLimiter, validateBody(changeEmailSchema), changeEmailHandler)
router.post("/change-email/confirm", authenticateToken, passwordResetConfirmRateLimiter, validateBody(confirmEmailChangeSchema), confirmEmailChangeHandler)
router.patch("/me", authenticateToken, validateBody(updateNameSchema), updateNameHandler)
router.delete("/me", authenticateToken, validateBody(deleteAccountSchema), deleteAccountHandler)

router.post("/password-reset/request", passwordResetRequestRateLimiter, validateBody(passwordResetRequestSchema), requestPasswordResetHandler)
router.post("/password-reset/confirm", passwordResetConfirmRateLimiter, validateBody(passwordResetConfirmSchema), confirmPasswordResetHandler)

export default router
