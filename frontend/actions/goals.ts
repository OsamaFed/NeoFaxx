"use server";

import { fetchApi, readApiData } from "@/lib/server/api";
import { GOAL_VIEW_PATHS, revalidatePaths } from "@/lib/server/actionHelpers";
import { toErrorMessage } from "@/lib/utils";

export type Goals = {
  id: number;
  user_id: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

export type GoalsActionState = { success?: boolean; message?: string };

export async function getGoals(): Promise<Goals | null> {
  const response = await fetchApi("/goals");
  if (response.status === 404) {
    // Only the API's exact missing-goals response permits an onboarding redirect.
    // Proxy failures must throw, and this consumed body must not reach readApiData.
    const body = (await response.json().catch(() => null)) as { message?: unknown } | null;
    if (body?.message === "User goals not found") return null;
    throw new Error("API request failed");
  }
  return readApiData<Goals>(response);
}

export async function upsertGoals(values: {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}): Promise<GoalsActionState> {
  const calories = values.calories;
  const protein = values.protein || 0;
  const carbs = values.carbs || 0;
  const fat = values.fat || 0;

  if (!Number.isInteger(calories) || calories <= 0) {
    return { message: "A positive calorie goal is required" };
  }

  try {
    const existing = await fetchApi("/goals");
    const response = await fetchApi("/goals", {
      method: existing.ok ? "PATCH" : "POST",
      body: JSON.stringify({ calories, protein, carbs, fat }),
    });
    await readApiData(response);
    revalidatePaths(GOAL_VIEW_PATHS);
    return { success: true };
  } catch (error) {
    return { message: toErrorMessage(error, "Unable to save goals") };
  }
}

export async function saveGoals(
  prevState: GoalsActionState,
  formData: FormData
): Promise<GoalsActionState> {
  const calories = Number(formData.get("calories"));
  const protein = Number(formData.get("protein")) || 0;
  const carbs = Number(formData.get("carbs")) || 0;
  const fat = Number(formData.get("fat")) || 0;

  if (!Number.isInteger(calories) || calories <= 0) {
    return { message: "A positive calorie goal is required" };
  }

  try {
    const response = await fetchApi("/goals", {
      method: "PATCH",
      body: JSON.stringify({ calories, protein, carbs, fat }),
    });
    await readApiData(response);
    revalidatePaths(GOAL_VIEW_PATHS);
    return { success: true };
  } catch (error) {
    return { message: toErrorMessage(error, "Unable to save goals") };
  }
}
