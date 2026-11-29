export const MAX_CALORIES = 20_000;
export const MAX_MACRO_GRAMS = 5_000;

export function exceedsMax(value: number | "", max: number): boolean {
  return typeof value === "number" && value > max;
}