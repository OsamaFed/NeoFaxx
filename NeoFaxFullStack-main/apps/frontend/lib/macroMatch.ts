import { MAX_CALORIES, MAX_MACRO_GRAMS } from "@/lib/limits";
import type { TranslationKey } from "@/lib/i18n/dictionary";

type Translate = (key: TranslationKey, vars?: Record<string, string | number>) => string;

// Keep tolerance and energy factors in sync with apps/backend/src/utils/validation.js.
export const MACRO_TOLERANCE_PERCENT = 0.02;
export const MIN_TOLERANCE_KCAL = 10;
type MacroField = "protein" | "carbs" | "fat";

type MacroFix =
  | { kind: "macro"; field: MacroField; min: number; max: number }
  | { kind: "calories"; min: number; max: number }
  | { kind: "macrosTooHigh"; total: number; max: number };

type MacroValues = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

function toleranceKcal(calories: number): number {
  return Math.max(calories * MACRO_TOLERANCE_PERCENT, MIN_TOLERANCE_KCAL);
}

function macroTotalKcal({ protein, carbs, fat }: Omit<MacroValues, "calories">): number {
  return protein * 4 + carbs * 4 + fat * 9;
}

export function impliedCalories({ protein, carbs, fat }: Omit<MacroValues, "calories">): number {
  return macroTotalKcal({ protein, carbs, fat });
}

// Rank deviations relative to each macro's size; ties favor protein, carbs, then fat.
function suggestMacroFix(values: MacroValues): MacroFix | null {
  const { calories, protein, carbs, fat } = values;

  // Non-positive calories are handled by macroFixMessage; the API accepts all-zero macros.
  if (!Number.isFinite(calories) || calories <= 0) return null;
  if (protein === 0 && carbs === 0 && fat === 0) return null;

  const total = macroTotalKcal(values);
  const tolerance = toleranceKcal(calories);
  if (Math.abs(calories - total) <= tolerance) return null;

  const candidates: { field: MacroField; perGram: number; otherKcal: number }[] = [
    { field: "protein", perGram: 4, otherKcal: carbs * 4 + fat * 9 },
    { field: "carbs", perGram: 4, otherKcal: protein * 4 + fat * 9 },
    { field: "fat", perGram: 9, otherKcal: protein * 4 + carbs * 4 },
  ];

  let best: { field: MacroField; min: number; max: number; score: number } | null = null;

  for (const candidate of candidates) {
    // Hold the other two macros fixed when computing this macro's valid band.
    const rawMin = (calories - tolerance - candidate.otherKcal) / candidate.perGram;
    const rawMax = (calories + tolerance - candidate.otherKcal) / candidate.perGram;
    // ceil/floor so every value inside the shown band really does pass the API.
    const min = Math.max(0, Math.ceil(rawMin));
    const max = Math.min(MAX_MACRO_GRAMS, Math.floor(rawMax));
    if (min > max) continue;

    const current = values[candidate.field];
    const distance = current < min ? min - current : current > max ? current - max : 0;
    const score = current > 0 ? distance / current : Number.POSITIVE_INFINITY;
    if (!best || score > best.score) best = { field: candidate.field, min, max, score };
  }

  if (best) return { kind: "macro", field: best.field, min: best.min, max: best.max };

  // If no single macro can absorb the gap, suggest a calorie range instead.
  const min = Math.max(1, Math.ceil(total / (1 + MACRO_TOLERANCE_PERCENT)));
  const max = Math.min(MAX_CALORIES, Math.floor(total / (1 - MACRO_TOLERANCE_PERCENT)));
  if (min <= max) return { kind: "calories", min, max };

  return { kind: "macrosTooHigh", total, max: MAX_CALORIES };
}

export function macroFixMessage(values: MacroValues, t: Translate): string | null {
  if (!Number.isFinite(values.calories) || values.calories <= 0) {
    return t("caloriesMustBePositive");
  }

  const fix = suggestMacroFix(values);
  if (!fix) return null;
  if (fix.kind === "macro") return t("macroRangeError", { macro: t(fix.field), min: fix.min, max: fix.max });
  if (fix.kind === "calories") return t("caloriesRangeError", { min: fix.min, max: fix.max });
  return t("macrosTooHighError", { total: fix.total, max: fix.max });
}
