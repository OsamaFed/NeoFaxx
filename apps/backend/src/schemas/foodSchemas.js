import { z } from "zod"
import { MAX_CALORIES, MAX_MACRO_GRAMS } from "../config/limits.js"
import { isCalendarDate, isAcceptableMealDate } from "../utils/dates.js"

const calendarDate = (label) => z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} must be in YYYY-MM-DD format`)
  .refine(isCalendarDate, `${label} must be a real calendar date`)

// Only for dates a client writes. Range/query params may legitimately be old.
const mealDate = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
  .refine(isAcceptableMealDate, "Date cannot be in the future")

// Macro consistency alone cannot prevent column overflow; cap calories and macros.

const mealCalories = z
  .number()
  .int("Calories must be a whole number")
  .nonnegative("Calories must be zero or positive")
  .max(MAX_CALORIES, `Calories cannot exceed ${MAX_CALORIES}`)

// Share goal bounds with registration, which writes the same row.
export const goalCalories = z
  .number()
  .int()
  .positive("Calories must be positive")
  .max(MAX_CALORIES, `Calories cannot exceed ${MAX_CALORIES}`)

export const macroGrams = (label) =>
  z
    .number()
    .nonnegative(`${label} must be zero or positive`)
    .max(MAX_MACRO_GRAMS, `${label} cannot exceed ${MAX_MACRO_GRAMS}`)

// Keep keys in sync with apps/frontend/lib/nutrition/micronutrients.ts; reject arbitrary JSON keys and magnitudes.
// The loose cap permits supplement-scale doses while bounding direct-API input.
const KNOWN_MICRONUTRIENTS = [
  "saturatedFat",
  "transFat",
  "cholesterol",
  "sodium",
  "fiber",
  "totalSugars",
  "addedSugars",
  "vitaminD",
  "calcium",
  "iron",
  "potassium"
]

const micronutrientsSchema = z
  .partialRecord(z.enum(KNOWN_MICRONUTRIENTS), z.number().nonnegative().max(1_000_000))
  .nullable()
  .optional()

const servingFields = {
  serving_size: z.number().positive().max(MAX_MACRO_GRAMS).nullable().optional(),
  serving_unit: z.enum(["g", "ml", "serving"]).nullable().optional()
}

// PATCH must send the pair together; omitted fields leave an existing serving intact.
function hasServingPair({ serving_size, serving_unit }) {
  if (serving_size === undefined && serving_unit === undefined) return true
  if (serving_size === null && serving_unit === null) return true
  return typeof serving_size === "number" && typeof serving_unit === "string"
}

const servingPairError = { message: "Serving size and unit must be provided together", path: ["serving_size"] }

export const createMealSchema = z.object({
  ...servingFields,
  name: z.string().min(1, "Meal name is required"),
  calories: mealCalories,
  protein: macroGrams("Protein").optional().default(0),
  carbs: macroGrams("Carbs").optional().default(0),
  fat: macroGrams("Fat").optional().default(0),
  date: mealDate.optional(),
  micronutrients: micronutrientsSchema,
  // The service requires a verified token, not just this client-asserted source flag.
  source: z.enum(["scan"]).optional(),
  scanToken: z.string().min(1).max(2000).optional(),
  // Accept confirmation, never client-supplied validation_status; the backend computes it.
  confirmMismatch: z.boolean().optional()
}).refine(hasServingPair, servingPairError)

export const updateMealSchema = z.object({
  ...servingFields,
  name: z.string().min(1, "Meal name is required").optional(),
  calories: mealCalories.optional(),
  protein: macroGrams("Protein").optional(),
  carbs: macroGrams("Carbs").optional(),
  fat: macroGrams("Fat").optional(),
  micronutrients: micronutrientsSchema,
  confirmMismatch: z.boolean().optional()
}).refine(hasServingPair, servingPairError)

export const createGoalsSchema = z.object({
  calories: goalCalories,
  protein: macroGrams("Protein").optional().default(0),
  carbs: macroGrams("Carbs").optional().default(0),
  fat: macroGrams("Fat").optional().default(0)
})

export const updateGoalsSchema = z.object({
  calories: goalCalories.optional(),
  protein: macroGrams("Protein").optional(),
  carbs: macroGrams("Carbs").optional(),
  fat: macroGrams("Fat").optional()
})


export const idParamSchema = z.object({
  id: z.coerce.number().int().positive("Meal id must be a positive integer")
})

export const dateParamSchema = z.object({ date: calendarDate("Date").optional() })

// Bounded in the service as well (31 days); this only rejects reversed ranges
// before they reach it. Lexical ordering is chronological for YYYY-MM-DD.
export const dateRangeParamSchema = z
  .object({
    start: calendarDate("Start date"),
    end: calendarDate("End date")
  })
  .refine(({ start, end }) => start <= end, {
    message: "Start date must be on or before end date"
  })

// Bound input before upstream URL interpolation and caching; mirrored in apps/frontend/actions/food.ts.
export const barcodeParamSchema = z.object({
  barcode: z
    .string()
    .regex(/^\d{8,14}$/, "Barcode must be 8 to 14 digits")
})

// Exclusive date cursor; limit counts whole calendar days, never splitting a day across pages.
export const mealHistoryQuerySchema = z.object({
  cursor: calendarDate("Cursor").optional(),
  limit: z.coerce
    .number()
    .int()
    .min(1, "Limit must be at least 1")
    .max(31, "Limit cannot exceed 31")
    .default(10)
})
