import { AppError } from "../utils/errors.js"
import { findGoalsByUserId, findGoalsByUserIdUncached, insertGoal, updateGoalData } from "../repositories/goalsRepository.js"
import { validateMacros } from "../utils/validation.js"

export async function getGoals(userId) {
  const goals = await findGoalsByUserId(userId)
  if (!goals) {
    throw new AppError("User goals not found", 404)
  }
  return goals
}

export async function createGoals(userId, body) {
  const { calories, protein = 0, carbs = 0, fat = 0 } = body

  if (calories === undefined) {
    throw new AppError("Missing required field: calories", 400)
  }

  const validated = validateMacros(calories, protein, carbs, fat)

  try {
    return await insertGoal(userId, validated.calories, validated.protein, validated.carbs, validated.fat)
  } catch (error) {
    if (error.code === "23505") {
      throw new AppError("Goals already exist for this account, use update instead", 409)
    }
    throw error
  }
}

export async function updateGoals(userId, body) {
  // Read uncached: this is immediately followed by a write, and the cached copy
  // could predate another change to the same row.

  const currentGoals = await findGoalsByUserIdUncached(userId)
  if (!currentGoals) {
    throw new AppError("User goals not found", 404)
  }

  const updatedGoals = {
    ...currentGoals,
    ...body,
    calories: Number(body.calories ?? currentGoals.calories),
    protein: Number(body.protein ?? currentGoals.protein),
    carbs: Number(body.carbs ?? currentGoals.carbs),
    fat: Number(body.fat ?? currentGoals.fat)
  }

  const validated = validateMacros(
    updatedGoals.calories,
    updatedGoals.protein,
    updatedGoals.carbs,
    updatedGoals.fat
  )

  return updateGoalData(userId, validated.calories, validated.protein, validated.carbs, validated.fat)
}
