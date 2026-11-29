import type { MacroPercentages } from "@/lib/nutrition/macros";

export type MacroSplitId = "balanced" | "lowFat" | "highProtein" | "lowerCarb";

export type MacroSplit = {
  id: MacroSplitId;
  labelKey: "splitBalanced" | "splitLowFat" | "splitHighProtein" | "splitLowerCarb";
  carbs: number;
  protein: number;
  fat: number;
};

export const MACRO_SPLITS: MacroSplit[] = [
  { id: "balanced", labelKey: "splitBalanced", carbs: 0.5, protein: 0.2, fat: 0.3 },
  { id: "lowFat", labelKey: "splitLowFat", carbs: 0.5, protein: 0.3, fat: 0.2 },
  { id: "lowerCarb", labelKey: "splitLowerCarb", carbs: 0.3, protein: 0.3, fat: 0.4 },
  { id: "highProtein", labelKey: "splitHighProtein", carbs: 0.4, protein: 0.4, fat: 0.2 },
];

export const roundGrams = (kcal: number, percent: number, kcalPerGram: number) =>
  Math.round((kcal * percent) / kcalPerGram);

/** Splits are taught as fractions; the editor's draft holds 0-100 percentages. */
export const splitToPercentages = (split: MacroSplit): MacroPercentages => ({
  protein: split.protein * 100,
  carbs: split.carbs * 100,
  fat: split.fat * 100,
});
