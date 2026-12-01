import { sendSuccess } from "../utils/response.js"
import {
  addMeal,
  removeMeal,
  editMeal,
  getDayData,
  getMealsRange,
  getMealHistory,
  getOverviewData
} from "../services/mealsService.js"

const DEFAULT_WEEKS = 4

function parseWeeks(value) {
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return DEFAULT_WEEKS
  return Math.min(Math.floor(parsed), 12)
}

export async function createMealHandler(req, res, next) {
  try {
    const newMeal = await addMeal(req.user.userId, req.body)
    sendSuccess(res, newMeal, "Meal created successfully", 201)
  } catch (error) {
    next(error)
  }
}

export async function deleteMealHandler(req, res, next) {
  try {
    await removeMeal(req.params.id, req.user.userId)
    res.sendStatus(204)
  } catch (error) {
    next(error)
  }
}

export async function updateMealHandler(req, res, next) {
  try {
    const updatedMeal = await editMeal(req.params.id, req.user.userId, req.body)
    sendSuccess(res, updatedMeal, "Meal updated successfully")
  } catch (error) {
    next(error)
  }
}

export async function getDayDataHandler(req, res, next) {
  try {
    const data = await getDayData(req.user.userId, req.params.date)
    sendSuccess(res, data, "Day data retrieved")
  } catch (error) {
    next(error)
  }
}

export async function getMealsRangeHandler(req, res, next) {
  try {
    const meals = await getMealsRange(req.user.userId, req.params.start, req.params.end)
    sendSuccess(res, meals, "Meal range retrieved")
  } catch (error) {
    next(error)
  }
}

export async function getMealHistoryHandler(req, res, next) {
  try {
    const { cursor, limit } = req.validatedQuery
    const page = await getMealHistory(req.user.userId, cursor, limit)
    sendSuccess(res, page, "Meal history retrieved")
  } catch (error) {
    next(error)
  }
}

export async function getOverviewHandler(req, res, next) {
  try {
    const weeks = parseWeeks(req.query.weeks)
    const data = await getOverviewData(req.user.userId, req.params.date, weeks)
    sendSuccess(res, data, "Overview retrieved")
  } catch (error) {
    next(error)
  }
}
