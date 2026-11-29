import { sendSuccess } from "../utils/response.js"
import { calculateCaloriesService } from "../services/calorieService.js"

export function calculateCaloriesHandler(req, res, next) {
  try {
    const result = calculateCaloriesService(req.body)
    sendSuccess(res, result, "Calories calculated successfully")
  } catch (error) {
    next(error)
  }
}