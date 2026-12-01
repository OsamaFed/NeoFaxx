"use server";

import { fetchApi, readApiData } from "@/lib/server/api";
import { actionFailure, MEAL_VIEW_PATHS, revalidatePaths } from "@/lib/server/actionHelpers";
import { getLocalDateString, toErrorMessage } from "@/lib/utils";
import { MICRONUTRIENT_FIELDS } from "@/lib/nutrition/micronutrients";
import type { MealConsistency } from "@/lib/nutrition/mealConsistency";
import type { ServingUnit } from "@/lib/nutrition/mealServing";
import type { RecipeIngredient } from "@/lib/nutrition/recipes";

export type MealActionState = {
  success?: boolean;
  message?: string;
  code?: "MEAL_CONFIRMATION_REQUIRED" | "MEAL_BLOCKED" | "RECIPE_BLOCKED" | "RECIPE_BOUNDS";
  details?: MealConsistency;
};

function toMealActionError(error: unknown, fallback: string): MealActionState {
  const failure = actionFailure(error, fallback);
  return {
    message: failure.message,
    ...(failure.code ? { code: failure.code as MealActionState["code"] } : {}),
    ...(failure.details ? { details: failure.details as MealConsistency } : {}),
  };
}

export type Meal = {
  id: number;
  user_id: number;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  date: string;
  created_at: string;
  micronutrients?: Record<string, number> | null;
  serving_size?: number | null;
  serving_unit?: ServingUnit | null;
  ingredients?: RecipeIngredient[] | null;
  // Persisted by the backend on every save; never sent by the client.
  validation_status?: "normal" | "warning";
};

export type DayStats = {
  date: string;
  calories: { consumed: number; goal: number; remaining: number };
  protein: { consumed: number; goal: number; remaining: number };
  carbs: { consumed: number; goal: number; remaining: number };
  fat: { consumed: number; goal: number; remaining: number };
};

export type WeeklyStats = {
  days: { date: string; calories: number; protein: number; carbs: number; fat: number; goalMet: boolean }[];
  average: { calories: number; protein: number; carbs: number; fat: number };
  goals: { id: number; user_id: number; calories: number; protein: string; carbs: string; fat: string };
};

export type MonthlyStats = {
  weeks: { weekStart: string; weekEnd: string; avgCalories: number; avgProtein: number; avgCarbs: number; avgFat: number }[];
  goals: { id: number; user_id: number; calories: number; protein: string; carbs: string; fat: string };
};

export type DayData = { meals: Meal[]; stats: DayStats };
export type OverviewData = { weekly: WeeklyStats; monthly: MonthlyStats };

function collectMicronutrients(formData: FormData): Record<string, number> | null {
  const result: Record<string, number> = {};
  for (const { key } of MICRONUTRIENT_FIELDS) {
    const raw = formData.get(`micro_${key}`);
    if (typeof raw === "string" && raw !== "") {
      const value = Number(raw);
      if (!Number.isNaN(value)) result[key] = value;
    }
  }
  return Object.keys(result).length > 0 ? result : null;
}

function collectServing(formData: FormData) {
  const size = formData.get("serving_size");
  if (size === null || size === "") return {};
  return {
    serving_size: Number(size),
    serving_unit: formData.get("serving_unit"),
  };
}

export async function addMeal(
  _prevState: MealActionState,
  formData: FormData
): Promise<MealActionState> {
  const name = String(formData.get("name") ?? "").trim();
  const calories = Number(formData.get("calories"));
  const protein = Number(formData.get("protein")) || 0;
  const carbs = Number(formData.get("carbs")) || 0;
  const fat = Number(formData.get("fat")) || 0;
  const date = formData.get("date");
  const micronutrients = collectMicronutrients(formData);
  // The backend requires a valid scan token to preserve label values.
  const source = formData.get("source") === "scan" ? "scan" : undefined;
  const scanToken = formData.get("scanToken");
  // Confirmation belongs to this snapshot, never the next meal's form state.
  const confirmMismatch = formData.get("confirmMismatch") === "true";

  if (!name) {
    return { message: "Meal name is required" };
  }
  if (Number.isNaN(calories) || calories < 0) {
    return { message: "A valid calorie amount is required" };
  }

  try {
    const response = await fetchApi("/meals", {
      method: "POST",
      body: JSON.stringify({
        name,
        calories,
        protein,
        carbs,
        fat,
        ...collectServing(formData),
        ...(typeof date === "string" && date ? { date } : {}),
        ...(micronutrients ? { micronutrients } : {}),
        ...(source ? { source } : {}),
        ...(typeof scanToken === "string" && scanToken ? { scanToken } : {}),
        ...(confirmMismatch ? { confirmMismatch } : {}),
      }),
    });
    await readApiData(response);
    revalidatePaths(MEAL_VIEW_PATHS);
    return { success: true };
  } catch (error) {
    return toMealActionError(error, "Unable to add meal");
  }
}

export async function getDayData(date: string): Promise<DayData | null> {
  try {
    const response = await fetchApi(`/meals/day/${date}`);
    return await readApiData<DayData>(response);
  } catch {
    return null;
  }
}

export async function getMealsRange(startDate: string, endDate: string): Promise<Meal[] | null> {
  try {
    const response = await fetchApi(`/meals/range/${startDate}/${endDate}`);
    return await readApiData<Meal[]>(response);
  } catch {
    return null;
  }
}

export type MealHistoryPage = { meals: Meal[] | null; nextCursor: string | null };

export async function getMealHistory(cursor: string | null, limit: number = 10): Promise<MealHistoryPage | null> {
  try {
    const params = new URLSearchParams();
    if (cursor) params.set("cursor", cursor);
    params.set("limit", String(limit));
    const response = await fetchApi(`/meals/history?${params.toString()}`);
    return await readApiData<MealHistoryPage>(response);
  } catch {
    return null;
  }
}

export async function getOverviewData(date?: string, weeks: number = 4): Promise<OverviewData | null> {
  try {
    const targetDate = date ?? getLocalDateString();
    const response = await fetchApi(`/meals/stats/overview/${targetDate}?weeks=${weeks}`);
    return await readApiData<OverviewData>(response);
  } catch {
    return null;
  }
}

export async function updateMeal(id: number, formData: FormData): Promise<MealActionState> {
  const name = String(formData.get("name") ?? "").trim();
  const calories = Number(formData.get("calories"));
  const protein = Number(formData.get("protein")) || 0;
  const carbs = Number(formData.get("carbs")) || 0;
  const fat = Number(formData.get("fat")) || 0;
  const micronutrients = collectMicronutrients(formData);
  const confirmMismatch = formData.get("confirmMismatch") === "true";

  if (!name) {
    return { message: "Meal name is required" };
  }
  if (Number.isNaN(calories) || calories < 0) {
    return { message: "A valid calorie amount is required" };
  }

  try {
    const response = await fetchApi(`/meals/${id}`, {
      method: "PATCH",
      body: JSON.stringify({
        name,
        calories,
        protein,
        carbs,
        fat,
        ...collectServing(formData),
        micronutrients,
        ...(confirmMismatch ? { confirmMismatch } : {}),
      }),
    });
    await readApiData(response);
    revalidatePaths(MEAL_VIEW_PATHS);
    return { success: true };
  } catch (error) {
    return toMealActionError(error, "Unable to update meal");
  }
}

export async function deleteMeal(id: number): Promise<MealActionState> {
  try {
    const response = await fetchApi(`/meals/${id}`, { method: "DELETE" });
    await readApiData(response);
    revalidatePaths(MEAL_VIEW_PATHS);
    return { success: true };
  } catch (error) {
    return { message: toErrorMessage(error, "Unable to delete meal") };
  }
}
