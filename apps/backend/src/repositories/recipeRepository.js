import { db } from "../config/db.js"
import { AppError } from "../utils/errors.js"

export function findRecipes(userId) {
  return db.any("SELECT * FROM recipes WHERE user_id = $1 ORDER BY created_at DESC, id DESC", [userId])
}
export function findRecipe(id, userId) {
  return db.oneOrNone("SELECT * FROM recipes WHERE id = $1 AND user_id = $2", [id, userId])
}
function values(userId, recipe) {
  return [userId, recipe.name, recipe.servings, JSON.stringify(recipe.ingredients), recipe.calories, recipe.protein, recipe.carbs, recipe.fat]
}
export function insertRecipe(userId, recipe) {
  return db.tx(async (transaction) => {
    // Serialize creations for this user across processes, before counting.
    await transaction.one("SELECT id FROM users WHERE id = $1 FOR UPDATE", [userId])
    const { count } = await transaction.one("SELECT count(*)::int AS count FROM recipes WHERE user_id = $1", [userId])
    if (Number(count) >= 100) throw new AppError("Recipe limit reached", 422, { code: "RECIPE_LIMIT" })
    return transaction.one("INSERT INTO recipes (user_id, name, servings, ingredients, calories, protein, carbs, fat) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8) RETURNING *", values(userId, recipe))
  })
}
export function updateRecipe(id, userId, recipe) {
  return db.oneOrNone("UPDATE recipes SET name = $2, servings = $3, ingredients = $4::jsonb, calories = $5, protein = $6, carbs = $7, fat = $8, updated_at = now() WHERE user_id = $1 AND id = $9 RETURNING *", [...values(userId, recipe), id])
}
export function deleteRecipe(id, userId) {
  return db.result("DELETE FROM recipes WHERE id = $1 AND user_id = $2", [id, userId])
}
