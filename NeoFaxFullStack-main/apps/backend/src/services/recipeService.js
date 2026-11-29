import { findRecipes, findRecipe, insertRecipe, updateRecipe, deleteRecipe } from "../repositories/recipeRepository.js"
import { insertMeal } from "../repositories/mealsRepository.js"
import { scaleRecipeIngredients, scaleRecipeTotals, recipeTotals, recipeStatus } from "../utils/recipeNutrition.js"
import { todayString } from "../utils/dates.js"
import { clearUserCache } from "../utils/cache.js"
import { AppError } from "../utils/errors.js"

function notFound() {
  throw new AppError("Recipe not found", 404, { code: "RECIPE_NOT_FOUND" })
}
function build(body) {
  const ingredients = scaleRecipeIngredients(body.ingredients)
  const totals = recipeTotals(ingredients)
  recipeStatus(totals)
  return { name: body.name, servings: body.servings, ingredients, ...totals }
}
export const listRecipes = (userId) => findRecipes(userId)
export async function getRecipe(id, userId) {
  return await findRecipe(id, userId) ?? notFound()
}
export function createRecipe(userId, body) {
  return insertRecipe(userId, build(body))
}
export async function editRecipe(id, userId, body) {
  const existing = await getRecipe(id, userId)
  return await updateRecipe(id, userId, build({ ...existing, ...body })) ?? notFound()
}
export async function removeRecipe(id, userId) {
  if ((await deleteRecipe(id, userId)).rowCount === 0) notFound()
}
async function log(userId, recipe, { date, servingsLogged }) {
  const ratio = servingsLogged / Number(recipe.servings)
  const ingredients = scaleRecipeIngredients(recipe.ingredients, ratio)
  const totals = scaleRecipeTotals(recipe, ratio)
  const status = recipeStatus(totals)
  const meal = await insertMeal(userId, recipe.name, totals.calories, totals.protein, totals.carbs, totals.fat,
    date ?? todayString(), null, status, servingsLogged, "serving", ingredients)
  clearUserCache(userId)
  return meal
}
export async function logRecipe(id, userId, body) {
  return log(userId, await getRecipe(id, userId), body)
}
export function logBuilder(userId, body) {
  return log(userId, build(body), body)
}
