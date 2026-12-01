import { z } from "zod"
import { MAX_CALORIES, MAX_MACRO_GRAMS, MAX_QUANTITY } from "../config/limits.js"
import { isAcceptableMealDate } from "../utils/dates.js"

const quantity = z.number().positive().max(MAX_QUANTITY)
const nutrients = {
  calories: z.number().nonnegative().max(MAX_CALORIES),
  protein: z.number().nonnegative().max(MAX_MACRO_GRAMS),
  carbs: z.number().nonnegative().max(MAX_MACRO_GRAMS),
  fat: z.number().nonnegative().max(MAX_MACRO_GRAMS)
}
export const recipeIngredientSchema = z.object({
  name: z.string().trim().min(1).max(200),
  quantity,
  unit: z.enum(["g", "ml", "serving"]),
  ...nutrients,
  basis: z.object({ quantity, ...nutrients }).optional()
})
const recipeFields = {
  name: z.string().trim().min(1).max(200),
  servings: z.number().int().min(1).max(100),
  ingredients: z.array(recipeIngredientSchema).min(1).max(50)
}
export const createRecipeSchema = z.object(recipeFields)
export const updateRecipeSchema = z.object(recipeFields).partial()
  .refine((value) => Object.keys(value).length > 0, "Provide at least one recipe field")
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isAcceptableMealDate, "Date cannot be in the future")
const logFields = { date: date.optional(), servingsLogged: z.number().min(0.01).max(100) }
export const logRecipeSchema = z.object(logFields)
export const logBuilderSchema = z.object({ ...recipeFields, ...logFields })
