// Shared by schemas and recipe math to prevent drift; deliberately below database limits.
export const MAX_CALORIES = 20_000
export const MAX_MACRO_GRAMS = 5_000

// Ingredient quantities are grams/millilitres/servings, so they share the macro
// ceiling rather than the calorie one.
export const MAX_QUANTITY = MAX_MACRO_GRAMS
