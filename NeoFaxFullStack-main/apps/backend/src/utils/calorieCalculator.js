import { AppError } from "./errors.js"

export const ACTIVITY_MULTIPLIERS = Object.freeze({
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725
})

export function calculateBMR({ weightKg, heightCm, age, gender }) {
  if (!Number.isFinite(weightKg) || weightKg <= 0) {
    throw new AppError("Weight must be a positive number (kg)", 400)
  }
  if (!Number.isFinite(heightCm) || heightCm <= 0) {
    throw new AppError("Height must be a positive number (cm)", 400)
  }
  if (!Number.isInteger(age) || age <= 0) {
    throw new AppError("Age must be a positive integer (years)", 400)
  }
  if (gender !== "male" && gender !== "female") {
    throw new AppError('Gender must be "male" or "female"', 400)
  }

  const base = (10 * weightKg) + (6.25 * heightCm) - (5 * age)
  return gender === "male" ? base + 5 : base - 161
}

export function calculateTDEE({ weightKg, heightCm, age, gender, activityLevel }) {
  const multiplier = ACTIVITY_MULTIPLIERS[activityLevel]
  if (!multiplier) {
    throw new AppError(
      `Activity level must be one of: ${Object.keys(ACTIVITY_MULTIPLIERS).join(", ")}`,
      400
    )
  }

  const bmr = calculateBMR({ weightKg, heightCm, age, gender })

  return {
    bmr: Math.round(bmr),
    tdee: Math.round(bmr * multiplier),
    activityLevel,
    activityMultiplier: multiplier
  }
}