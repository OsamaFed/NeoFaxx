import { db } from "../config/db.js"
import { clearUserCache, getOrSet } from "../utils/cache.js"

const GOALS_TTL_MS = 5 * 60 * 1000

// Uncached read. Callers that are about to write, or that validate against the
// current row, must use this so they never read their own stale cache.
export async function findGoalsByUserIdUncached(userId) {
  return db.oneOrNone('SELECT * FROM goals WHERE user_id = $1', [userId])
}

export async function findGoalsByUserId(userId) {
  return getOrSet(userId, "goals", GOALS_TTL_MS, () => findGoalsByUserIdUncached(userId))
}

export async function insertGoal(userId, calories, protein, carbs, fat) {
  const goals = await db.one(
    'INSERT INTO goals (user_id, calories, protein, carbs, fat) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [userId, calories, protein, carbs, fat]
  )
  clearUserCache(userId)
  return goals
}

export async function updateGoalData(userId, calories, protein, carbs, fat) {
  const goals = await db.oneOrNone(
    'UPDATE goals SET calories = COALESCE($1, calories), protein = COALESCE($2, protein), carbs = COALESCE($3, carbs), fat = COALESCE($4, fat) WHERE user_id = $5 RETURNING *',
    [calories, protein, carbs, fat, userId]
  )
  clearUserCache(userId)
  return goals
}
