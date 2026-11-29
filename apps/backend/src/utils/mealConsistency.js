import { AppError } from "./errors.js"

// Keep constants, evaluation order and boundaries in sync with apps/frontend/lib/nutrition/mealConsistency.ts.
// Meal warnings can be confirmed; goals and registration must retain strict validateMacros().
export const NORMAL_MAX_PERCENT = 10
export const WARNING_MAX_PERCENT = 20
export const MIN_TOLERANCE_KCAL = 10

const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9 }

// Quantize to numeric(10,2) before validation so rounding cannot cross a status boundary.
export function quantizeMacros(value) {
  return Math.round(Number(value) * 100) / 100
}

export function normalizeMealValues({ calories, protein = 0, carbs = 0, fat = 0 }) {
  return {
    calories: Number(calories),
    protein: quantizeMacros(protein),
    carbs: quantizeMacros(carbs),
    fat: quantizeMacros(fat)
  }
}

export function macroCalories({ protein, carbs, fat }) {
  return protein * KCAL_PER_GRAM.protein + carbs * KCAL_PER_GRAM.carbs + fat * KCAL_PER_GRAM.fat
}

// Returns the classification for already-normalized values. Callers that hold
// raw input (strings from pg, strings from a form) must normalize first.
export function classifyNormalizedMeal({ calories, protein, carbs, fat }) {
  const macro = macroCalories({ protein, carbs, fat })
  const difference = Math.abs(calories - macro)
  // When exactly one side is zero this is the non-zero side, so the ratio is
  // 100% without a special case.
  const scale = Math.max(calories, macro)

  const result = (status) => ({
    status,
    enteredCalories: calories,
    macroCalories: macro,
    differenceKcal: difference,
    differencePercent: scale === 0 ? 0 : (difference / scale) * 100
  })

  if (calories === 0 && macro === 0) return result("normal")

  // Calorie-only logs have unknown macros, not incorrect ones.
  if (calories > 0 && protein === 0 && carbs === 0 && fat === 0) return result("normal")

  // Allow absolute label-rounding noise even at low calories.
  if (difference <= MIN_TOLERANCE_KCAL) return result("normal")

  // Avoid division-induced float error at status boundaries.
  if (difference * 100 <= NORMAL_MAX_PERCENT * scale) return result("normal")
  if (difference * 100 <= WARNING_MAX_PERCENT * scale) return result("warning")
  return result("blocked")
}

export function classifyMealConsistency(raw) {
  const values = normalizeMealValues(raw)

  for (const value of Object.values(values)) {
    // NaN would silently classify as blocked and Infinity as normal; neither is
    // a real answer. Negatives are the schema's job.
    if (!Number.isFinite(value)) {
      throw new AppError("Macro values must be finite numbers", 400)
    }
  }

  return classifyNormalizedMeal(values)
}

// Arithmetic alternatives under 4/4/9, not nutritional advice; vary one macro at a time.
export function buildCorrectionSuggestions({ calories, protein, carbs, fat }) {
  const candidates = [
    { field: "protein", grams: (calories - carbs * KCAL_PER_GRAM.carbs - fat * KCAL_PER_GRAM.fat) / KCAL_PER_GRAM.protein },
    { field: "carbs", grams: (calories - protein * KCAL_PER_GRAM.protein - fat * KCAL_PER_GRAM.fat) / KCAL_PER_GRAM.carbs },
    { field: "fat", grams: (calories - protein * KCAL_PER_GRAM.protein - carbs * KCAL_PER_GRAM.carbs) / KCAL_PER_GRAM.fat }
  ]

  return candidates
    .filter(({ grams }) => Number.isFinite(grams) && grams >= 0)
    .map(({ field, grams }) => ({ field, grams: quantizeMacros(grams) }))
}

// Verified scans already showed a label warning; save as labeled without prompting again.
export function resolveMealStatus(consistency, { isScan = false, confirmed = false } = {}) {
  if (isScan) {
    return consistency.status === "normal" ? "normal" : "warning"
  }

  if (consistency.status === "blocked") {
    throw new AppError(
      "Calorie and macro values are too far apart to save",
      422,
      { code: "MEAL_BLOCKED", details: consistency }
    )
  }

  if (consistency.status === "warning" && !confirmed) {
    throw new AppError(
      "Calorie and macro values differ; confirmation required",
      422,
      { code: "MEAL_CONFIRMATION_REQUIRED", details: consistency }
    )
  }

  return consistency.status
}
