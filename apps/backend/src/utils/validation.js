import jwt from "jsonwebtoken"
import { AppError } from "./errors.js"

const MACRO_WARNING_MIN_CALORIES = 20

// Strict macro rule; keep in sync with apps/frontend/lib/nutrition/macroMatch.ts, not the meal warning bands.
export const MACRO_TOLERANCE_PERCENT = 0.02

export function macrosAreAllZero({ calories, protein, carbs, fat }) {
  return Number(calories) > MACRO_WARNING_MIN_CALORIES &&
    protein === 0 && carbs === 0 && fat === 0
}

export function validateMacros(calories, protein = 0, carbs = 0, fat = 0, tolerancePercent = MACRO_TOLERANCE_PERCENT) {
  const parsedCalories = Number(calories)
  const parsedProtein = Number(protein)
  const parsedCarbs = Number(carbs)
  const parsedFat = Number(fat)

  if (
    Number.isNaN(parsedCalories) ||
    Number.isNaN(parsedProtein) ||
    Number.isNaN(parsedCarbs) ||
    Number.isNaN(parsedFat)
  ) {
    throw new AppError("Macro values must be numeric", 400)
  }

  const hasMacros = parsedProtein !== 0 || parsedCarbs !== 0 || parsedFat !== 0

  if (hasMacros) {
    const calculated = (parsedProtein * 4) + (parsedCarbs * 4) + (parsedFat * 9)
    const difference = Math.abs(parsedCalories - calculated)
    const tolerance = Math.max(parsedCalories * tolerancePercent, 10)

    if (difference > tolerance) {
      throw new AppError("Calorie count does not match macro values", 400)
    }
  }

  return {
    calories: parsedCalories,
    protein: parsedProtein,
    carbs: parsedCarbs,
    fat: parsedFat
  }
}

export function inferMissingMacro(name, calories, protein, carbs, fat) {
  const values = { calories, protein, carbs, fat }
  const missing = Object.keys(values).filter(
    (key) => values[key] === null || values[key] === undefined
  )

  if (missing.length !== 1) {
    return { name, ...values, needsManualScan: missing.length > 1 || macrosAreAllZero(values) }
  }

  const missingKey = missing[0]

  switch (missingKey) {
    case "calories":
      values.calories = (values.protein * 4) + (values.carbs * 4) + (values.fat * 9)
      break
    case "protein":
      values.protein = (values.calories - (values.carbs * 4) - (values.fat * 9)) / 4
      break
    case "carbs":
      values.carbs = (values.calories - (values.protein * 4) - (values.fat * 9)) / 4
      break
    case "fat":
      values.fat = (values.calories - (values.protein * 4) - (values.carbs * 4)) / 9
      break
  }

  if (values[missingKey] < 0) {
    values[missingKey] = null
    return { name, ...values, needsManualScan: true }
  }

  values[missingKey] = Number(values[missingKey].toFixed(1))
  return { name, ...values, needsManualScan: macrosAreAllZero(values) }
}

// How far submitted scan values may move from the scanned snapshot, per
// field, relative to their common scale. Typo fixes pass; wholesale
// replacement does not.
export const SCAN_SNAPSHOT_LEASH = 0.25
const SCAN_SNAPSHOT_FLOOR = { calories: 10, protein: 1, carbs: 1, fat: 1 }

// A client-supplied source flag is not proof: require a recent scan token for this user.
// Bound composition changes, not serving size: all fields may scale by a common factor.
// Editable values prevent full provenance; the snapshot leash only bounds fabrication.
export function verifyScanToken(scanToken, userId, values) {
  let decoded
  try {
    decoded = jwt.verify(scanToken, process.env.JWT_SECRET)
  } catch {
    throw new AppError("Invalid or expired scan token", 400)
  }

  if (!decoded || decoded.type !== "scan" || decoded.userId !== userId || !decoded.snapshot) {
    throw new AppError("Invalid scan token", 400)
  }

  const coerced = {}
  const scales = []
  for (const key of ["calories", "protein", "carbs", "fat"]) {
    const base = Number(decoded.snapshot[key])
    const next = Number(values[key])
    if (!Number.isFinite(base) || !Number.isFinite(next)) {
      throw new AppError("Invalid scan token", 400)
    }
    if (base === 0) {
      if (Math.abs(next) > SCAN_SNAPSHOT_FLOOR[key]) {
        throw new AppError("Meal values differ too much from the scanned values", 400)
      }
      coerced[key] = next
      continue
    }
    scales.push(next / base)
    coerced[key] = next
  }

  const sorted = [...scales].sort((a, b) => a - b)
  const median = sorted[Math.floor(sorted.length / 2)]
  for (const scale of scales) {
    if (Math.abs(scale - median) > Math.max(Math.abs(median) * SCAN_SNAPSHOT_LEASH, 0.05)) {
      throw new AppError("Meal values differ too much from the scanned values", 400)
    }
  }
  return coerced
}
