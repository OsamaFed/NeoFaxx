import { AppError } from "../utils/errors.js"
import { findMealsByDate, findMealByIdAndUser, insertMeal, deleteMealData, updateMealData, findMealsInRange, findMealsHistoryPage } from "../repositories/mealsRepository.js"
import { findGoalsByUserId } from "../repositories/goalsRepository.js"
import { verifyScanToken } from "../utils/validation.js"
import { classifyMealConsistency, normalizeMealValues, resolveMealStatus } from "../utils/mealConsistency.js"
import { isServingResize } from "../utils/mealServing.js"
import { scaleRecipeIngredients, scaleRecipeTotals, recipeStatus } from "../utils/recipeNutrition.js"
import { clearUserCache, getOrSet } from "../utils/cache.js"
import { addDays, daysInRange, todayString } from "../utils/dates.js"

const DAY_DATA_TTL_MS = 5 * 60 * 1000
const OVERVIEW_TTL_MS = 5 * 60 * 1000
const DAYS_PER_WEEK = 7
// Bound database scans and response size for hand-crafted ranges.
const MAX_RANGE_DAYS = 31
const DEFAULT_HISTORY_DAYS = 10
const MAX_HISTORY_DAYS = 31

export async function addMeal(userId, body) {
  let { name, calories, protein = 0, carbs = 0, fat = 0, date, micronutrients = null, source, confirmMismatch = false } = body

  if (!name || calories === undefined) {
    throw new AppError("Missing required fields: name or calories", 400)
  }

  // Saving as labeled requires a verified scan and bounded snapshot changes, not just a source flag.
  const isScan = source === "scan"
  const validated = isScan
    ? verifyScanToken(body.scanToken, userId, { calories, protein, carbs, fat })
    : normalizeMealValues({ calories, protein, carbs, fat })

  const consistency = classifyMealConsistency(validated)
  const validationStatus = resolveMealStatus(consistency, { isScan, confirmed: confirmMismatch })

  const meal = await insertMeal(
    userId,
    name,
    validated.calories,
    validated.protein,
    validated.carbs,
    validated.fat,
    date || todayString(),
    micronutrients,
    validationStatus,
    body.serving_size ?? null,
    body.serving_unit ?? null
  )

  clearUserCache(userId)
  return meal
}

export async function removeMeal(id, userId) {
  const results = await deleteMealData(id, userId)
  if (results.rowCount === 0) {
    throw new AppError("Meal not found", 404)
  }
  clearUserCache(userId)
}

export async function editMeal(id, userId, body) {
  const fields = {}

  for (const key of ["name", "calories", "protein", "carbs", "fat", "micronutrients", "serving_size", "serving_unit"]) {
    if (body[key] !== undefined) {
      fields[key] = body[key]
    }
  }

  let touchesMacros = fields.calories !== undefined || fields.protein !== undefined ||
    fields.carbs !== undefined || fields.fat !== undefined

  let snapshotResize = false
  let existing
  if (touchesMacros || fields.serving_size !== undefined || fields.micronutrients !== undefined) {
    existing = await findMealByIdAndUser(id, userId)
    if (!existing) throw new AppError("Meal not found", 404)
    if (existing.ingredients) {
      const metadataResize = fields.serving_size != null && fields.serving_unit === existing.serving_unit
      const ratio = fields.serving_size / Number(existing.serving_size)
      const resizeTotals = metadataResize ? scaleRecipeTotals(existing, ratio) : null
      // Recipe nutrition uses two decimal places, independently of the legacy
      // serving helper's one-decimal client comparison for other meal sources.
      const matchesResize = resizeTotals && ["calories", "protein", "carbs", "fat"].every((key) =>
        fields[key] === undefined || Number(fields[key]) === resizeTotals[key])
      if (metadataResize && (!touchesMacros || matchesResize)) {
        fields.ingredients = scaleRecipeIngredients(existing.ingredients, ratio)
        Object.assign(fields, resizeTotals)
        fields.validation_status = recipeStatus(fields)
        touchesMacros = true
        snapshotResize = true
      } else {
        const nutritionChanged = ["calories", "protein", "carbs", "fat"].some((key) =>
          fields[key] !== undefined && Number(fields[key]) !== Number(existing[key]))
        if (nutritionChanged || fields.serving_size !== undefined || fields.micronutrients !== undefined) fields.ingredients = null
      }
    }
  }

  if (touchesMacros) {
    existing ??= await findMealByIdAndUser(id, userId)
    if (!existing) {
      throw new AppError("Meal not found", 404)
    }

    // Compare normalized values so resubmitting unchanged nutrition needs no fresh confirmation.
    const merged = normalizeMealValues({
      calories: fields.calories ?? existing.calories,
      protein: fields.protein ?? existing.protein,
      carbs: fields.carbs ?? existing.carbs,
      fat: fields.fat ?? existing.fat
    })
    const stored = normalizeMealValues({
      calories: existing.calories,
      protein: existing.protein,
      carbs: existing.carbs,
      fat: existing.fat
    })

    const changed = merged.calories !== stored.calories ||
      merged.protein !== stored.protein ||
      merged.carbs !== stored.carbs ||
      merged.fat !== stored.fat

    fields.calories = merged.calories
    fields.protein = merged.protein
    fields.carbs = merged.carbs
    fields.fat = merged.fat

    if (changed && !snapshotResize) {
      const consistency = classifyMealConsistency(merged)
      // A proportional resize retains the composition already accepted at save
      // time (including scanned labels). Any composition change uses the normal
      // gate. Verify against the stored meal, never a client-provided reference.
      fields.validation_status = !existing.ingredients && isServingResize(existing, fields)
        ? (consistency.status === "normal" ? "normal" : "warning")
        : resolveMealStatus(consistency, { confirmed: body.confirmMismatch === true })
    }
  }

  const updatedMeal = await updateMealData(id, userId, fields)
  if (!updatedMeal) {
    throw new AppError("Meal not found", 404)
  }

  clearUserCache(userId)
  return updatedMeal
}

function sumMacros(meals) {
  return {
    calories: meals.reduce((sum, meal) => sum + Number(meal.calories), 0),
    protein: meals.reduce((sum, meal) => sum + Number(meal.protein), 0),
    carbs: meals.reduce((sum, meal) => sum + Number(meal.carbs), 0),
    fat: meals.reduce((sum, meal) => sum + Number(meal.fat), 0)
  }
}

function buildStats(date, totals, goals) {
  return {
    date,
    calories: { consumed: totals.calories, goal: goals.calories, remaining: goals.calories - totals.calories },
    protein: { consumed: totals.protein, goal: goals.protein, remaining: goals.protein - totals.protein },
    carbs: { consumed: totals.carbs, goal: goals.carbs, remaining: goals.carbs - totals.carbs },
    fat: { consumed: totals.fat, goal: goals.fat, remaining: goals.fat - totals.fat }
  }
}

function averageMacros(days) {
  const daysWithData = days.filter((day) => day.calories > 0)
  const count = daysWithData.length || 1

  return {
    calories: Math.round(daysWithData.reduce((sum, day) => sum + day.calories, 0) / count),
    protein: Math.round(daysWithData.reduce((sum, day) => sum + day.protein, 0) / count),
    carbs: Math.round(daysWithData.reduce((sum, day) => sum + day.carbs, 0) / count),
    fat: Math.round(daysWithData.reduce((sum, day) => sum + day.fat, 0) / count)
  }
}

function buildWeekBuckets(meals, firstDay, count, length = DAYS_PER_WEEK) {
  const buckets = []

  for (let index = 0; index < count; index++) {
    const weekStart = addDays(firstDay, index * length)
    const weekEnd = addDays(weekStart, length - 1)

    const weekMeals = meals.filter((meal) => meal.date >= weekStart && meal.date <= weekEnd)
    const totals = sumMacros(weekMeals)
    const daysWithData = new Set(weekMeals.map((meal) => meal.date)).size || 1

    buckets.push({
      weekStart,
      weekEnd,
      avgCalories: Math.round(totals.calories / daysWithData),
      avgProtein: Math.round(totals.protein / daysWithData),
      avgCarbs: Math.round(totals.carbs / daysWithData),
      avgFat: Math.round(totals.fat / daysWithData)
    })
  }

  return buckets
}

export async function getDayData(userId, date) {
  const targetDate = date || todayString()

  return getOrSet(userId, `day:${targetDate}`, DAY_DATA_TTL_MS, async () => {
    const [meals, goals] = await Promise.all([
      findMealsByDate(userId, targetDate),
      findGoalsByUserId(userId)
    ])

    if (!goals) {
      throw new AppError("User goals not found", 404)
    }

    return { meals, stats: buildStats(targetDate, sumMacros(meals), goals) }
  })
}

export async function getMealsRange(userId, startDate, endDate) {
  const length = daysInRange(startDate, endDate)

  if (length < 1) {
    throw new AppError("Start date must be on or before end date", 400)
  }
  if (length > MAX_RANGE_DAYS) {
    throw new AppError(`Date range cannot exceed ${MAX_RANGE_DAYS} days`, 400)
  }

  return getOrSet(userId, `range:${startDate}:${endDate}`, DAY_DATA_TTL_MS, () =>
    findMealsInRange(userId, startDate, endDate)
  )
}

export async function getMealHistory(userId, cursor, limit = DEFAULT_HISTORY_DAYS) {
  const dayLimit = Math.min(Math.max(limit, 1), MAX_HISTORY_DAYS)

  // Fetch one extra date so the caller can tell whether another page exists.
  const meals = await getOrSet(
    userId,
    `history:${cursor ?? "start"}:${dayLimit}`,
    DAY_DATA_TTL_MS,
    () => findMealsHistoryPage(userId, cursor ?? null, dayLimit + 1)
  )

  const dates = []
  const seenDates = new Set()
  for (const meal of meals) {
    if (!seenDates.has(meal.date)) {
      seenDates.add(meal.date)
      dates.push(meal.date)
    }
  }

  if (dates.length <= dayLimit) {
    return { meals, nextCursor: null }
  }

  // Drop the extra (oldest) date and resume strictly before the last kept one.
  const keptDates = new Set(dates.slice(0, dayLimit))
  return {
    meals: meals.filter((meal) => keptDates.has(meal.date)),
    nextCursor: dates[dayLimit - 1]
  }
}

export async function getOverviewData(userId, endDate, weeks = 4) {
  const endDateStr = endDate || todayString()
  const startDate = addDays(endDateStr, -(weeks * DAYS_PER_WEEK - 1))
  const weekStart = addDays(endDateStr, -(DAYS_PER_WEEK - 1))

  return getOrSet(userId, `overview:${endDateStr}:${weeks}`, OVERVIEW_TTL_MS, async () => {
    const [meals, goals] = await Promise.all([
      findMealsInRange(userId, startDate, endDateStr),
      findGoalsByUserId(userId)
    ])

    if (!goals) {
      throw new AppError("User goals not found", 404)
    }

    const days = []
    for (let offset = 0; offset < DAYS_PER_WEEK; offset++) {
      const dayStr = addDays(weekStart, offset)
      const totals = sumMacros(meals.filter((meal) => meal.date === dayStr))

      days.push({
        date: dayStr,
        calories: totals.calories,
        protein: totals.protein,
        carbs: totals.carbs,
        fat: totals.fat,
        goalMet: totals.calories > 0 && totals.calories <= goals.calories
      })
    }

    return {
      weekly: { days, average: averageMacros(days), goals },
      monthly: {
        weeks: buildWeekBuckets(meals, startDate, weeks),
        goals
      }
    }
  })
}
