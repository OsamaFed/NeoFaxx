import { recalculateForServing, type MacroValues } from "./calculations.ts";

type NumericValue = number | "";
type MacroFields = { [K in keyof MacroValues]: NumericValue };
type MicroFields = Record<string, NumericValue>;
export type ServingUnit = "g" | "ml" | "serving";

type ServingMeal = MacroValues & { serving_size?: number | null; serving_unit?: ServingUnit | null };

// Mirrors the backend verification so resizing an accepted label does not ask
// the user to correct its composition. Manual nutrition changes still use the gate.
export function isServingResize(existing: ServingMeal, next: ServingMeal): boolean {
  const baseSize = Number(existing.serving_size ?? 1);
  const baseUnit = existing.serving_unit ?? "serving";
  const size = Number(next.serving_size);
  if (!Number.isFinite(baseSize) || baseSize <= 0 || !Number.isFinite(size) || size <= 0 || next.serving_unit !== baseUnit) {
    return false;
  }
  const expected = size === baseSize ? existing : recalculateForServing(existing, size, baseSize);
  return (["calories", "protein", "carbs", "fat"] as const).every((key) =>
    Number.isFinite(Number(expected[key])) && Number(next[key]) === Number(expected[key])
  );
}

type Reference = { amount: number; macros: MacroFields; micros: MicroFields };
export type ServingState = {
  amount: NumericValue;
  macros: MacroFields;
  micros: MicroFields;
  reference: Reference | null;
};

type ServingAction =
  | { type: "amount"; value: NumericValue; rescale?: boolean }
  | { type: "macro"; key: keyof MacroValues; value: NumericValue }
  | { type: "micro"; key: string; value: NumericValue };

export function createServingState(
  amount: NumericValue,
  macros: MacroFields = { calories: "", protein: "", carbs: "", fat: "" },
  micros: MicroFields = {},
): ServingState {
  return {
    amount, macros, micros,
    reference: amount !== "" && amount > 0 ? { amount, macros, micros } : null,
  };
}

// Quantity changes always use a stable reference, never the last rounded result.
// A nutrition correction establishes a new reference at the displayed amount.
export function servingReducer(state: ServingState, action: ServingAction): ServingState {
  if (action.type === "macro") {
    return createServingState(state.amount, { ...state.macros, [action.key]: action.value }, state.micros);
  }
  if (action.type === "micro") {
    return createServingState(state.amount, state.macros, { ...state.micros, [action.key]: action.value });
  }
  const amount = action.value;
  // Manual creation enters totals for a quantity; typing its first weight must
  // not multiply those totals once per keystroke. Scan/edit have a known base.
  if (action.rescale === false) return createServingState(amount, state.macros, state.micros);
  // Empty/zero is an intermediate typing state, not a request to erase nutrition.
  if (amount === "" || amount <= 0 || !Number.isFinite(amount)) return { ...state, amount };
  if (!state.reference) return createServingState(amount, state.macros, state.micros);

  const reference = state.reference;
  if (amount === reference.amount) {
    return { ...state, amount, macros: reference.macros, micros: reference.micros };
  }
  const scaled = recalculateForServing({
    calories: Number(reference.macros.calories),
    protein: Number(reference.macros.protein),
    carbs: Number(reference.macros.carbs),
    fat: Number(reference.macros.fat),
  }, amount, reference.amount);
  const macros = { ...reference.macros };
  for (const key of Object.keys(scaled) as (keyof MacroValues)[]) {
    if (macros[key] !== "") macros[key] = scaled[key];
  }
  const ratio = amount / reference.amount;
  const micros: MicroFields = {};
  for (const [key, value] of Object.entries(reference.micros)) {
    micros[key] = value === "" ? "" : Math.round(value * ratio * 100) / 100;
  }
  return { ...state, amount, macros, micros };
}
