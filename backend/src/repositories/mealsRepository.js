import { db } from "../config/db.js"

export async function findMealsByDate(userId, date) {
  return db.any('SELECT * FROM meals WHERE user_id = $1 AND date = $2 ORDER BY id DESC', [userId, date])
}

export async function findMealByIdAndUser(id, userId) {
  return db.oneOrNone('SELECT * FROM meals WHERE id = $1 AND user_id = $2', [id, userId])
}

export async function insertMeal(userId, name, calories, protein, carbs, fat, date, micronutrients, validationStatus = "normal", servingSize = null, servingUnit = null, ingredients = null) {
  return db.one(
    'INSERT INTO meals (user_id, name, calories, protein, carbs, fat, date, micronutrients, validation_status, serving_size, serving_unit, ingredients) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb) RETURNING *',
    [userId, name, calories, protein, carbs, fat, date, micronutrients, validationStatus, servingSize, servingUnit, ingredients === null ? null : JSON.stringify(ingredients)]
  )
}

export async function deleteMealData(id, userId) {
  return db.result('DELETE FROM meals WHERE id = $1 AND user_id = $2', [id, userId])
}

const UPDATABLE_FIELDS = ["name", "calories", "protein", "carbs", "fat", "micronutrients", "validation_status", "serving_size", "serving_unit", "ingredients"]

export async function updateMealData(id, userId, fields) {
  const entries = Object.entries(fields).filter(
    ([key, value]) => UPDATABLE_FIELDS.includes(key) && value !== undefined
  )

  if (entries.length === 0) {
    return db.oneOrNone("SELECT * FROM meals WHERE id = $1 AND user_id = $2", [id, userId])
  }

  const assignments = entries.map(([key], index) => `${key} = $${index + 1}`)
  const values = entries.map(([key, value]) => key === "ingredients" && value !== null ? JSON.stringify(value) : value)

  values.push(id, userId)
  const idParam = entries.length + 1
  const userIdParam = entries.length + 2

  return db.oneOrNone(
    `UPDATE meals SET ${assignments.join(", ")} WHERE id = $${idParam} AND user_id = $${userIdParam} RETURNING *`,
    values
  )
}
export async function findMealsInRange(userId, startDate, endDate) {
  return db.any(
    'SELECT * FROM meals WHERE user_id = $1 AND date BETWEEN $2 AND $3 ORDER BY date ASC',
    [userId, startDate, endDate]
  )
}

// Page whole days before an exclusive date cursor so date groups cannot split across pages.
export async function findMealsHistoryPage(userId, beforeDate, dayLimit) {
  return db.any(
    `WITH page_dates AS (
       SELECT DISTINCT date
       FROM meals
       WHERE user_id = $1 AND ($2::date IS NULL OR date < $2::date)
       ORDER BY date DESC
       LIMIT $3
     )
     SELECT meals.*
     FROM meals
     JOIN page_dates USING (date)
     WHERE meals.user_id = $1
     ORDER BY meals.date DESC, meals.created_at DESC, meals.id DESC`,
    [userId, beforeDate, dayLimit]
  )
}
