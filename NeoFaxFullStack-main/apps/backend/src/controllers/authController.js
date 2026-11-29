import { AppError } from "../utils/errors.js"
import { sendSuccess } from "../utils/response.js"
import { logger } from "../utils/logger.js"
import { requestPasswordResetService, confirmPasswordResetService } from "../services/passwordResetService.js"
import {
  registerService,
  loginService,
  getProfileService,
  refreshTokenService,
  changePasswordService,
  changeEmailService,
  confirmEmailChangeService,
  updateNameService,
  deleteUserService,
  loginWithGoogle,
  logoutService
} from "../services/authService.js"

export async function registerHandler(req, res, next) {
  try {
    const data = await registerService(req.body)
    logger.info("User registered", { userId: data.newUser.id })
    sendSuccess(res, {
      token: data.token,
      refreshToken: data.refreshToken,
      user: data.newUser,
      goals: data.newGoal
    }, "Registration successful", 201)
  } catch (error) {
    next(error)
  }
}

export async function loginHandler(req, res, next) {
  try {
    const data = await loginService(req.body)
    logger.info("User logged in", { userId: data.user.id })
    sendSuccess(res, data, "Login successful")
  } catch (error) {
    next(error)
  }
}

export async function googleHandler(req, res, next) {
  try {
    const data = await loginWithGoogle(req.body.idToken, req.body.existingPassword)
    logger.info("User logged in with Google", { userId: data.user.id })
    sendSuccess(res, data, "Google login successful")
  } catch (error) {
    next(error)
  }
}

export async function logoutHandler(req, res, next) {
  try {
    await logoutService(req.user, req.body?.refreshToken)
    logger.info("User logged out", { userId: req.user.userId })
    sendSuccess(res, null, "Logged out successfully")
  } catch (error) {
    next(error)
  }
}

export async function getProfileHandler(req, res, next) {
  try {
    const user = await getProfileService(req.user.userId)
    sendSuccess(res, user, "Profile retrieved")
  } catch (error) {
    next(error)
  }
}

export async function refreshHandler(req, res, next) {
  try {
    const newToken = await refreshTokenService(req.body.refreshedToken)
    sendSuccess(res, newToken, "Token refreshed")
  } catch (error) {
    next(error)
  }
}

export async function changePasswordHandler(req, res, next) {
  try {
    await changePasswordService(req.user.userId, req.body)
    logger.info("Password changed", { userId: req.user.userId })
    sendSuccess(res, null, "Password updated successfully")
  } catch (error) {
    next(error)
  }
}

export async function changeEmailHandler(req, res, next) {
  try {
    const updatedUser = await changeEmailService(req.user.userId, req.body)
    sendSuccess(res, updatedUser, "Verification code sent")
  } catch (error) {
    next(error)
  }
}

export async function confirmEmailChangeHandler(req, res, next) {
  try {
    const updatedUser = await confirmEmailChangeService(req.user.userId, req.body)
    logger.info("Email changed", { userId: req.user.userId })
    sendSuccess(res, updatedUser, "Email updated successfully")
  } catch (error) {
    next(error)
  }
}

export async function updateNameHandler(req, res, next) {
  try {
    const updatedUser = await updateNameService(req.user.userId, req.body)
    logger.info("Name updated", { userId: req.user.userId })
    sendSuccess(res, updatedUser, "Name updated successfully")
  } catch (error) {
    next(error)
  }
}

export async function deleteAccountHandler(req, res, next) {
  try {
    await deleteUserService(req.user.userId, req.body)
    logger.info("Account deleted", { userId: req.user.userId })
    res.sendStatus(204)
  } catch (error) {
    next(error)
  }
}

export async function requestPasswordResetHandler(req, res, next) {
  try {
    const userId = await requestPasswordResetService({ email: req.body.email })
    // Only logged when a code actually went out; silent skips (unknown email,
    // Google-only account, throttle) must not produce an audit line.
    if (userId) {
      logger.info("Password reset requested", { userId })
    }
    // Uniform success regardless of outcome: the endpoint must not become an
    // account-existence oracle by revealing whether the address is registered.
    sendSuccess(res, null, "If that email is registered, a code is on its way.")
  } catch (error) {
    next(error)
  }
}

export async function confirmPasswordResetHandler(req, res, next) {
  try {
    const userId = await confirmPasswordResetService(req.body)
    logger.info("Password reset completed", { userId })
    sendSuccess(res, null, "Password updated. Sign in with your new password.")
  } catch (error) {
    next(error)
  }
}
