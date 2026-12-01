import { quantizeMacros, type MealMacros } from "./mealConsistency.ts";
import type { TranslationKey } from "../i18n/dictionary/index.ts";
import { servingReducer, type ServingState } from "./mealServing.ts";

export type RecipeUnit = "g" | "ml" | "serving";
export type IngredientBasis = MealMacros & { quantity: number };
export type RecipeIngredient = MealMacros & {
  name: string;
  quantity: number;
  unit: RecipeUnit;
  basis?: IngredientBasis;
};
export type RecipeInput = { name: string; servings: number; ingredients: RecipeIngredient[] };
export type Recipe = RecipeInput & MealMacros & {
  id: number;
  user_id: number;
  created_at: string;
  updated_at: string;
};

export const RECIPE_MAX_INGREDIENTS = 50;
const macroKeys = ["calories", "protein", "carbs", "fat"] as const;
type NumericValue = number | "";
export type IngredientDraft = {
  name: string;
  quantity: NumericValue;
  unit: RecipeUnit;
  calories: NumericValue;
  protein: NumericValue;
  carbs: NumericValue;
  fat: NumericValue;
  basis: IngredientBasis | null;
};

function roundNutrition(values: MealMacros, ratio = 1): MealMacros {
  return {
    calories: Math.round(values.calories * ratio),
    protein: quantizeMacros(values.protein * ratio),
    carbs: quantizeMacros(values.carbs * ratio),
    fat: quantizeMacros(values.fat * ratio),
  };
}

export function resizeIngredient(ingredient: RecipeIngredient, quantity: number): RecipeIngredient {
  const basis = ingredient.basis ?? {
    quantity: ingredient.quantity,
    calories: ingredient.calories,
    protein: ingredient.protein,
    carbs: ingredient.carbs,
    fat: ingredient.fat,
  };
  return { ...ingredient, quantity, basis, ...ingredientNutrition(basis, quantity) };
}

function ingredientNutrition(basis: IngredientBasis, quantity: number): MealMacros {
  // Keep evaluation order identical to the backend, including half-rounding
  // boundaries (50 kcal / 100 g at 29 g must be 15 kcal, not 14).
  return roundNutrition({
    calories: basis.calories * quantity / basis.quantity,
    protein: basis.protein * quantity / basis.quantity,
    carbs: basis.carbs * quantity / basis.quantity,
    fat: basis.fat * quantity / basis.quantity,
  });
}

export function sumRecipeIngredients(ingredients: RecipeIngredient[]): MealMacros {
  const totals = { calories: 0, protein: 0, carbs: 0, fat: 0 };
  for (const ingredient of ingredients) {
    const values = resizeIngredient(ingredient, ingredient.quantity);
    for (const key of macroKeys) totals[key] += values[key];
  }
  return roundNutrition(totals);
}

export function scaleRecipeTotals(recipe: MealMacros & { servings: number }, servingsLogged: number): MealMacros {
  return roundNutrition(recipe, servingsLogged / recipe.servings);
}

// Preserve meal quantity/micronutrient behavior, but use recipe storage's two-decimal macros.
export function recipeServingReducer(state: ServingState, action: Parameters<typeof servingReducer>[1]): ServingState {
  const next = servingReducer(state, action);
  if (action.type !== "amount" || action.rescale === false || action.value === "" || action.value <= 0 || !state.reference) return next;
  const reference = state.reference;
  const scaled = scaleRecipeTotals({
    calories: Number(reference.macros.calories), protein: Number(reference.macros.protein),
    carbs: Number(reference.macros.carbs), fat: Number(reference.macros.fat), servings: reference.amount,
  }, action.value);
  const macros = { ...next.macros };
  for (const key of macroKeys) if (reference.macros[key] !== "") macros[key] = scaled[key];
  return { ...next, macros };
}

export function macrosWithinBounds(values: MealMacros): boolean {
  return macroKeys.every((key) =>
    Number.isFinite(values[key]) && values[key] >= 0 && values[key] <= (key === "calories" ? 20_000 : 5_000)
  );
}

export function createIngredientDraft(ingredient?: RecipeIngredient): IngredientDraft {
  if (!ingredient) {
    return { name: "", quantity: "", unit: "g", calories: "", protein: "", carbs: "", fat: "", basis: null };
  }
  const normalized = resizeIngredient(ingredient, ingredient.quantity);
  return { ...normalized, basis: normalized.basis ?? null };
}

function draftBasis(draft: IngredientDraft): IngredientBasis {
  return {
    quantity: Number(draft.quantity),
    calories: Number(draft.calories),
    protein: Number(draft.protein),
    carbs: Number(draft.carbs),
    fat: Number(draft.fat),
  };
}

export function changeIngredientQuantity(draft: IngredientDraft, quantity: NumericValue, rescale = true): IngredientDraft {
  // Initial manual entry describes the entered amount; only established ingredients
  // and scanned labels have a known reference to scale from while typing.
  if (!rescale) return { ...draft, quantity, basis: null };
  if (quantity === "" || quantity <= 0) return { ...draft, quantity };
  const basis = draft.basis ?? (Number(draft.quantity) > 0 ? draftBasis(draft) : null);
  if (!basis) return { ...draft, quantity };
  const values: Pick<IngredientDraft, keyof MealMacros> = ingredientNutrition(basis, quantity);
  for (const key of macroKeys) if (draft[key] === "") values[key] = "";
  return { ...draft, quantity, ...values, basis };
}

export function changeIngredientMacro(draft: IngredientDraft, key: keyof MealMacros, value: NumericValue): IngredientDraft {
  // A correction establishes a fresh reference at the current amount.
  return { ...draft, [key]: value, basis: null };
}

export function ingredientFromDraft(draft: IngredientDraft): RecipeIngredient {
  const basis = draft.basis ?? draftBasis(draft);
  return resizeIngredient({
    name: draft.name.trim(), quantity: Number(draft.quantity), unit: draft.unit,
    ...roundNutrition(draftBasis(draft)), basis,
  }, Number(draft.quantity));
}

export function recipeErrorKey(code?: string): TranslationKey {
  switch (code) {
    case "RECIPE_BLOCKED": case "MEAL_BLOCKED": return "recipeBlocked";
    case "RECIPE_LIMIT": return "recipeLimit";
    case "RECIPE_BOUNDS": return "recipeBounds";
    case "RECIPE_NOT_FOUND": return "recipeNotFound";
    case "RECIPE_INVALID": return "recipeInvalid";
    default: return "recipeActionError";
  }
}
