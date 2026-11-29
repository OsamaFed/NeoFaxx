import { sendSuccess } from "../utils/response.js"
import { getGoals, createGoals, updateGoals } from "../services/goalsService.js"

export async function getGoalsHandler(req, res, next) {
  try {
    const goals = await getGoals(req.user.userId)
    sendSuccess(res, goals, "Goals retrieved")
  } catch (error) {
    next(error)
  }
}

export async function createGoalsHandler(req, res, next) {
  try {
    const newGoal = await createGoals(req.user.userId, req.body)
    sendSuccess(res, newGoal, "Goals created successfully", 201)
  } catch (error) {
    next(error)
  }
}

export async function updateGoalsHandler(req, res, next) {
  try {
    const updated = await updateGoals(req.user.userId, req.body)
    sendSuccess(res, updated, "Goals updated successfully")
  } catch (error) {
    next(error)
  }
}
