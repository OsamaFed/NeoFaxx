import type { TranslationKey } from "@/lib/i18n/dictionary";
import { exceedsMax, MAX_CALORIES, MAX_MACRO_GRAMS } from "@/lib/limits";
import { macroFixMessage } from "@/lib/nutrition/macroMatch";

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

export type GoalFields = {
  calories: number | "";
  protein: number | "";
  carbs: number | "";
  fat: number | "";
};

export type GoalValues = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

// NumericInput shows per-field errors; callers only need to block submission.
export function goalsOverLimit({ calories, protein, carbs, fat }: GoalFields): boolean {
  return (
    exceedsMax(calories, MAX_CALORIES) ||
    exceedsMax(protein, MAX_MACRO_GRAMS) ||
    exceedsMax(carbs, MAX_MACRO_GRAMS) ||
    exceedsMax(fat, MAX_MACRO_GRAMS)
  );
}

// Match server actions: positive integer calories, then API macro tolerance.
export function validateGoals(values: GoalValues, t: Translate): string | null {
  if (!Number.isInteger(values.calories) || values.calories <= 0) {
    return t("caloriesMustBePositive");
  }
  return macroFixMessage(values, t);
}

export function parseGoalFormData(formData: FormData): GoalValues {
  return {
    calories: Number(formData.get("calories")),
    protein: Number(formData.get("protein")) || 0,
    carbs: Number(formData.get("carbs")) || 0,
    fat: Number(formData.get("fat")) || 0,
  };
}
