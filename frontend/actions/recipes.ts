"use server";

import { ApiError, fetchApi, readApiData } from "@/lib/server/api";
import { actionFailure, RECIPE_VIEW_PATHS, revalidatePaths } from "@/lib/server/actionHelpers";
import { getSelectedDate, getTodayDateString } from "@/lib/server/session";
import { getLocalDateString, isDateString } from "@/lib/utils";
import type { Meal } from "@/actions/meals";
import type { IngredientBasis, Recipe, RecipeIngredient, RecipeInput } from "@/lib/nutrition/recipes";

export type { Recipe, RecipeIngredient, RecipeInput } from "@/lib/nutrition/recipes";
type Result<T> = { data?: T; success?: boolean; message?: string; code?: string };
type RawRecipe = Omit<Recipe, "calories" | "protein" | "carbs" | "fat"> & {
  calories: number | string; protein: number | string; carbs: number | string; fat: number | string;
};

function nutrition(values: { calories: unknown; protein: unknown; carbs: unknown; fat: unknown }) {
  return { calories: Number(values.calories), protein: Number(values.protein), carbs: Number(values.carbs), fat: Number(values.fat) };
}

function normalizeRecipe(recipe: RawRecipe): Recipe {
  return {
    ...recipe, ...nutrition(recipe), servings: Number(recipe.servings),
    ingredients: recipe.ingredients.map((ingredient) => ({
      ...ingredient, ...nutrition(ingredient), quantity: Number(ingredient.quantity),
      ...(ingredient.basis ? { basis: { ...nutrition(ingredient.basis), quantity: Number(ingredient.basis.quantity) } } : {}),
    })),
  };
}

function actionError(error: unknown): { message: string; code?: string } {
  const failure = actionFailure(error, "Unable to complete recipe request");
  return { message: failure.message, code: failure.code };
}

function revalidateRecipes(id?: number) {
  revalidatePaths(RECIPE_VIEW_PATHS);
  if (id) revalidatePaths([`/recipes/${id}/edit`]);
}

// Explicitly project the ingredient shape: scanToken/source and client-computed
// recipe totals never belong to this API, even when an action is called directly.
function ingredientPayload(ingredient: RecipeIngredient): RecipeIngredient {
  const basis: IngredientBasis | undefined = ingredient.basis ? {
    quantity: ingredient.basis.quantity,
    calories: ingredient.basis.calories, protein: ingredient.basis.protein,
    carbs: ingredient.basis.carbs, fat: ingredient.basis.fat,
  } : undefined;
  return {
    name: ingredient.name, quantity: ingredient.quantity, unit: ingredient.unit,
    calories: ingredient.calories, protein: ingredient.protein, carbs: ingredient.carbs, fat: ingredient.fat,
    ...(basis ? { basis } : {}),
  };
}

function recipePayload(input: Partial<RecipeInput>): Partial<RecipeInput> {
  return {
    ...(input.name !== undefined ? { name: input.name } : {}),
    ...(input.servings !== undefined ? { servings: input.servings } : {}),
    ...(input.ingredients !== undefined ? { ingredients: input.ingredients.map(ingredientPayload) } : {}),
  };
}

export async function getRecipes(): Promise<Result<Recipe[]>> {
  try {
    const data = await readApiData<RawRecipe[]>(await fetchApi("/recipes"));
    return { data: data.map(normalizeRecipe) };
  } catch (error) { return actionError(error); }
}

export async function getRecipe(id: number): Promise<Result<Recipe>> {
  try {
    const data = await readApiData<RawRecipe>(await fetchApi(`/recipes/${id}`));
    return { data: normalizeRecipe(data) };
  } catch (error) { return actionError(error); }
}

export async function createRecipe(input: RecipeInput): Promise<Result<Recipe>> {
  try {
    const data = await readApiData<RawRecipe>(await fetchApi("/recipes", { method: "POST", body: JSON.stringify(recipePayload(input)) }));
    revalidateRecipes();
    return { data: normalizeRecipe(data), success: true };
  } catch (error) { return actionError(error); }
}

export async function updateRecipe(id: number, input: Partial<RecipeInput>): Promise<Result<Recipe>> {
  try {
    const data = await readApiData<RawRecipe>(await fetchApi(`/recipes/${id}`, { method: "PATCH", body: JSON.stringify(recipePayload(input)) }));
    revalidateRecipes(id);
    return { data: normalizeRecipe(data), success: true };
  } catch (error) { return actionError(error); }
}

export async function deleteRecipe(id: number): Promise<Result<never>> {
  try {
    await readApiData(await fetchApi(`/recipes/${id}`, { method: "DELETE" }));
    revalidateRecipes(id);
    return { success: true };
  } catch (error) { return actionError(error); }
}

async function logValues(input: { date?: string; servingsLogged: number }) {
  const today = await getTodayDateString(getLocalDateString);
  const date = input.date ?? await getSelectedDate(today);
  if (!isDateString(date) || date > today) throw new ApiError("Invalid meal date", "RECIPE_INVALID");
  return { date, servingsLogged: input.servingsLogged };
}

export async function logRecipe(id: number, input: { date?: string; servingsLogged: number }): Promise<Result<Meal>> {
  try {
    const body = await logValues(input);
    const data = await readApiData<Meal>(await fetchApi(`/recipes/${id}/log`, { method: "POST", body: JSON.stringify(body) }));
    revalidateRecipes();
    return { data: { ...data, ...nutrition(data) }, success: true };
  } catch (error) { return actionError(error); }
}

export async function logRecipeDraft(input: RecipeInput & { date?: string; servingsLogged: number }): Promise<Result<Meal>> {
  try {
    const values = await logValues(input);
    const data = await readApiData<Meal>(await fetchApi("/recipes/log", { method: "POST", body: JSON.stringify({ ...recipePayload(input), ...values }) }));
    revalidateRecipes();
    return { data: { ...data, ...nutrition(data) }, success: true };
  } catch (error) { return actionError(error); }
}
