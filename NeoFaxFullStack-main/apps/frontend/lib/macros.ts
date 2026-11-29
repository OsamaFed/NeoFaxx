import { MAX_MACRO_GRAMS } from "@/lib/limits";

export type MacroKey = "protein" | "carbs" | "fat";
export type MacroPercentages = Record<MacroKey, number>;

export const MACRO_KEYS: readonly MacroKey[] = ["protein", "carbs", "fat"];

export const DEFAULT_MACRO_PERCENTAGES: MacroPercentages = {
  protein: 20,
  carbs: 50,
  fat: 30,
};

export const MACRO_KCAL_PER_GRAM: Record<MacroKey, number> = {
  protein: 4,
  carbs: 4,
  fat: 9,
};

export function toNumber(value: number | ""): number {
  return value === "" ? 0 : value;
}

/** Convert 0–100 percentages to whole grams for both display and submission. */
export function gramsFromPercent(calories: number, pct: number, key: MacroKey): number {
  if (!Number.isFinite(calories) || calories <= 0) return 0;
  const grams = Math.round((calories * pct) / 100 / MACRO_KCAL_PER_GRAM[key]);
  return Math.min(MAX_MACRO_GRAMS, Math.max(0, grams));
}

export function gramsFor(calories: number, pct: MacroPercentages): Record<MacroKey, number> {
  return {
    protein: gramsFromPercent(calories, pct.protein, "protein"),
    carbs: gramsFromPercent(calories, pct.carbs, "carbs"),
    fat: gramsFromPercent(calories, pct.fat, "fat"),
  };
}

export const SUGGESTED_GOALS_CALORIES = 2000;
export const SUGGESTED_MACRO_PERCENTAGES: MacroPercentages = {
  carbs: 40,
  protein: 30,
  fat: 30,
};
export const SUGGESTED_GOALS = {
  calories: SUGGESTED_GOALS_CALORIES,
  ...gramsFor(SUGGESTED_GOALS_CALORIES, SUGGESTED_MACRO_PERCENTAGES),
};

/** Grams to exact pct — deliberately not rounded, so nothing is lost on Apply. */
export function percentFromGrams(calories: number, grams: number, key: MacroKey): number {
  if (!Number.isFinite(calories) || calories <= 0) return 0;
  return (grams * MACRO_KCAL_PER_GRAM[key]) / calories * 100;
}

export function percentFromGramsFor(
  calories: number,
  grams: Record<MacroKey, number>
): MacroPercentages {
  return {
    protein: percentFromGrams(calories, grams.protein, "protein"),
    carbs: percentFromGrams(calories, grams.carbs, "carbs"),
    fat: percentFromGrams(calories, grams.fat, "fat"),
  };
}

export function percentTotal(pct: MacroPercentages): number {
  return pct.protein + pct.carbs + pct.fat;
}
