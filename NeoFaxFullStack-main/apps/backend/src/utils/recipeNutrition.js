import { AppError } from "./errors.js"
import { MAX_CALORIES, MAX_MACRO_GRAMS, MAX_QUANTITY } from "../config/limits.js"
import { classifyMealConsistency, quantizeMacros } from "./mealConsistency.js"

const keys = ["calories", "protein", "carbs", "fat"]
function bounds(message = "Recipe nutrition exceeds supported bounds") {
  throw new AppError(message, 422, { code: "RECIPE_BOUNDS" })
}
export function assertRecipeBounds(values) {
  for (const key of keys) {
    const value = Number(values[key])
    if (!Number.isFinite(value) || value < 0 || value > (key === "calories" ? MAX_CALORIES : MAX_MACRO_GRAMS)) bounds()
  }
}
// Scale the authoritative whole-recipe/meal nutrition, not the sum of rounded
// snapshot items. Independent ingredient rounding can otherwise lose calories.
export function scaleRecipeTotals(values, ratio) {
  if (!Number.isFinite(ratio) || ratio <= 0) bounds()
  const normalized = Object.fromEntries(keys.map((key) => [key, Number(values[key])]))
  assertRecipeBounds(normalized)
  const raw = Object.fromEntries(keys.map((key) => [key, normalized[key] * ratio]))
  assertRecipeBounds(raw)
  const totals = Object.fromEntries(keys.map((key) => [key, key === "calories" ? Math.round(raw[key]) : quantizeMacros(raw[key])]))
  assertRecipeBounds(totals)
  return totals
}
export function recipeStatus(values) {
  const consistency = classifyMealConsistency(values)
  if (consistency.status === "blocked") {
    throw new AppError("Recipe calories and macros are too far apart", 422, { code: "RECIPE_BLOCKED", details: consistency })
  }
  // Ingredient-defined nutrition can include label rounding; warnings are
  // accepted, but remain warnings. Calories always come from ingredients.
  return consistency.status
}
export function scaleRecipeIngredients(ingredients, ratio = 1) {
  return ingredients.map((ingredient) => {
    const basis = { ...(ingredient.basis ?? Object.fromEntries(["quantity", ...keys].map((key) => [key, ingredient[key]]))) }
    assertRecipeBounds(basis)
    const quantity = ingredient.quantity * ratio
    // Scale the quantity ceiling with servings; nutrition still obeys absolute bounds below.
    const maxScaledQuantity = MAX_QUANTITY * Math.max(1, ratio)
    if (!Number.isFinite(quantity) || quantity <= 0 || quantity > maxScaledQuantity || !Number.isFinite(basis.quantity) || basis.quantity <= 0 || basis.quantity > MAX_QUANTITY) bounds()
    const raw = Object.fromEntries(keys.map((key) => [key, basis[key] * quantity / basis.quantity]))
    assertRecipeBounds(raw)
    const values = Object.fromEntries(keys.map((key) => [key, key === "calories" ? Math.round(raw[key]) : quantizeMacros(raw[key])]))
    return { name: ingredient.name, quantity, unit: ingredient.unit, ...values, basis }
  })
}
export function recipeTotals(ingredients) {
  const totals = Object.fromEntries(keys.map((key) => [key, ingredients.reduce((sum, ingredient) => sum + ingredient[key], 0)]))
  assertRecipeBounds(totals)
  for (const key of keys) totals[key] = key === "calories" ? Math.round(totals[key]) : quantizeMacros(totals[key])
  return totals
}
