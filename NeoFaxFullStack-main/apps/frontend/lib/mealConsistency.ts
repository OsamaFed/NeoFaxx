/*
 * Keep constants, evaluation order and boundaries in sync with
 * apps/backend/src/utils/mealConsistency.js. Goals use the stricter macroMatch.ts rule.
 */

export const NORMAL_MAX_PERCENT = 10;
export const WARNING_MAX_PERCENT = 20;
export const MIN_TOLERANCE_KCAL = 10;

const KCAL_PER_GRAM = { protein: 4, carbs: 4, fat: 9 } as const;

export type MealMacros = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

/** Raw input: pg returns numeric(10,2) as a string, and forms submit strings. */
export type MealMacrosInput = {
  calories?: number | string;
  protein?: number | string;
  carbs?: number | string;
  fat?: number | string;
};

export type MealStatus = "normal" | "warning" | "blocked";

export type MealConsistency = {
  status: MealStatus;
  enteredCalories: number;
  macroCalories: number;
  differenceKcal: number;
  differencePercent: number;
};

export type CorrectionSuggestion = {
  field: "protein" | "carbs" | "fat";
  grams: number;
};

/** Macros are numeric(10,2) in the database; validate what will be stored. */
export function quantizeMacros(value: number): number {
  return Math.round(Number(value) * 100) / 100;
}

export function normalizeMealValues({
  calories,
  protein = 0,
  carbs = 0,
  fat = 0,
}: MealMacrosInput): MealMacros {
  return {
    calories: Number(calories),
    protein: quantizeMacros(Number(protein)),
    carbs: quantizeMacros(Number(carbs)),
    fat: quantizeMacros(Number(fat)),
  };
}

export function macroCalories({ protein, carbs, fat }: Omit<MealMacros, "calories">): number {
  return protein * KCAL_PER_GRAM.protein + carbs * KCAL_PER_GRAM.carbs + fat * KCAL_PER_GRAM.fat;
}

export function classifyNormalizedMeal({
  calories,
  protein,
  carbs,
  fat,
}: MealMacros): MealConsistency {
  const macro = macroCalories({ protein, carbs, fat });
  const difference = Math.abs(calories - macro);
  // With exactly one side at zero this is the non-zero side, so the ratio is
  // 100% without a special case.
  const scale = Math.max(calories, macro);

  const result = (status: MealStatus): MealConsistency => ({
    status,
    enteredCalories: calories,
    macroCalories: macro,
    differenceKcal: difference,
    differencePercent: scale === 0 ? 0 : (difference / scale) * 100,
  });

  if (calories === 0 && macro === 0) return result("normal");

  if (calories > 0 && protein === 0 && carbs === 0 && fat === 0) return result("normal");

  // Allow an absolute floor for label rounding.
  if (difference <= MIN_TOLERANCE_KCAL) return result("normal");

  if (difference * 100 <= NORMAL_MAX_PERCENT * scale) return result("normal");
  if (difference * 100 <= WARNING_MAX_PERCENT * scale) return result("warning");
  return result("blocked");
}

export function classifyMealConsistency(raw: MealMacrosInput): MealConsistency {
  return classifyNormalizedMeal(normalizeMealValues(raw));
}

export function mealNeedsAttention(values: MealMacrosInput): boolean {
  return classifyMealConsistency(values).status !== "normal";
}

/** Change one macro, holding the others fixed: arithmetic alternatives, not nutritional advice. */
export function buildCorrectionSuggestions({
  calories,
  protein,
  carbs,
  fat,
}: MealMacros): CorrectionSuggestion[] {
  const candidates: CorrectionSuggestion[] = [
    { field: "protein", grams: (calories - carbs * KCAL_PER_GRAM.carbs - fat * KCAL_PER_GRAM.fat) / KCAL_PER_GRAM.protein },
    { field: "carbs", grams: (calories - protein * KCAL_PER_GRAM.protein - fat * KCAL_PER_GRAM.fat) / KCAL_PER_GRAM.carbs },
    { field: "fat", grams: (calories - protein * KCAL_PER_GRAM.protein - carbs * KCAL_PER_GRAM.carbs) / KCAL_PER_GRAM.fat },
  ];

  return candidates
    .filter(({ grams }) => Number.isFinite(grams) && grams >= 0)
    .map(({ field, grams }) => ({ field, grams: quantizeMacros(grams) }));
}
