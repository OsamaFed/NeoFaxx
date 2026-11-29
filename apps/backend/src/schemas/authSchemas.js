import { z } from "zod"

import { goalCalories, macroGrams } from "./foodSchemas.js"

const newPassword = (label) => z.string().min(8, `${label} must be at least 8 characters`)
  .refine(value => Buffer.byteLength(value, "utf8") <= 72, `${label} must be at most 72 UTF-8 bytes`)

export const registerSchema = z.object({
  name: z.string().trim().min(3, "Name must be at least 3 characters"),
  email: z.string().email("Invalid email format"),
  password: newPassword("Password"),
  calories: goalCalories.optional(),
  protein: macroGrams("Protein").optional().default(0),
  carbs: macroGrams("Carbs").optional().default(0),
  fat: macroGrams("Fat").optional().default(0)
})

export const loginSchema = z.object({
  email: z.string().email("Invalid email format"),
  password: z.string().min(1, "Password is required")
})

export const googleSchema = z.object({
  idToken: z.string().min(1, "Google ID token is required"),
  existingPassword: z.string().min(1).optional()
})

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: newPassword("New password")
})

// Irreversible deletion needs explicit confirmation: password, or email for passwordless accounts.
export const deleteAccountSchema = z
  .object({
    currentPassword: z.string().min(1, "Current password is required").optional(),
    confirmEmail: z.string().min(1, "Email confirmation is required").optional()
  })
  .refine(
    (data) => (data.currentPassword ? !data.confirmEmail : !!data.confirmEmail),
    { message: "Provide either the current password or the account email" }
  )

export const changeEmailSchema = z.object({
  newEmail: z.string().email("Invalid email format")
})

export const confirmEmailChangeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Code must be 6 digits")
})

export const updateNameSchema = z.object({
  newName: z.string().trim().min(3, "Name must be at least 3 characters")
})

export const refreshTokenSchema = z.object({
  refreshedToken: z.string().min(1, "Refresh token is required")
})

// Optional so a client that does not have a refresh token on hand can still
// log out; the access token alone is always revoked server-side.
export const logoutSchema = z.object({
  refreshToken: z.string().min(1, "Refresh token is required").optional()
})

export const passwordResetRequestSchema = z.object({
  email: z.string().email("Invalid email format")
})

export const passwordResetConfirmSchema = z.object({
  email: z.string().email("Invalid email format"),
  code: z.string().regex(/^\d{6}$/, "Code must be 6 digits"),
  newPassword: newPassword("New password")
})
