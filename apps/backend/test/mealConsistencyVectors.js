// The single table of calorie/macro consistency vectors, used by both
// apps/backend/test/mealConsistency.test.js and apps/frontend/test/mealConsistency.test.ts so the
// two implementations cannot drift apart without a test failing on one side.
//
// Plain data only: no imports, so both runtimes can read it as-is.

export const CONSISTENCY_VECTORS = [
  // --- Threshold boundaries, 1000 kcal entered ---------------------------
  { name: "macro 900 is exactly 10%", input: { calories: 1000, protein: 225, carbs: 0, fat: 0 }, status: "normal", percent: 10 },
  { name: "macro 899 is 10.1%", input: { calories: 1000, protein: 224.75, carbs: 0, fat: 0 }, status: "warning" },
  { name: "macro 800 is exactly 20%", input: { calories: 1000, protein: 200, carbs: 0, fat: 0 }, status: "warning", percent: 20 },
  { name: "macro 1250 is exactly 20%", input: { calories: 1000, protein: 312.5, carbs: 0, fat: 0 }, status: "warning", percent: 20 },
  { name: "macro 799 is 20.1%", input: { calories: 1000, protein: 199.75, carbs: 0, fat: 0 }, status: "blocked" },
  { name: "macro 1251 is just above 20%", input: { calories: 1000, protein: 0, carbs: 0, fat: 139 }, status: "blocked" },
  { name: "300 vs 250 is 16.67%", input: { calories: 300, protein: 62.5, carbs: 0, fat: 0 }, status: "warning" },

  // --- Special values ----------------------------------------------------
  { name: "both zero", input: { calories: 0, protein: 0, carbs: 0, fat: 0 }, status: "normal", percent: 0 },
  { name: "0 entered vs 4 macro kcal hits the floor", input: { calories: 0, protein: 1, carbs: 0, fat: 0 }, status: "normal" },
  { name: "5 vs 8 hits the floor", input: { calories: 5, protein: 2, carbs: 0, fat: 0 }, status: "normal" },
  { name: "30 vs 25 hits the floor", input: { calories: 30, protein: 6.25, carbs: 0, fat: 0 }, status: "normal" },
  { name: "0 entered vs 100 macro kcal is blocked", input: { calories: 0, protein: 25, carbs: 0, fat: 0 }, status: "blocked" },
  { name: "exactly 10 kcal difference is normal", input: { calories: 500, protein: 127.5, carbs: 0, fat: 0 }, status: "normal" },
  { name: "calorie-only entry is normal", input: { calories: 250, protein: 0, carbs: 0, fat: 0 }, status: "normal" },

  // --- numeric strings, as pg returns numeric(10,2) ----------------------
  { name: "numeric strings are coerced", input: { calories: 1000, protein: "225.00", carbs: "0.00", fat: "0.00" }, status: "normal" },
  { name: "decimal macros", input: { calories: 183, protein: 12.5, carbs: 23.75, fat: 4.2 }, status: "normal" },
];

// Values that must be rejected rather than classified.
export const INVALID_VECTORS = [
  { name: "NaN calories", input: { calories: NaN, protein: 10, carbs: 0, fat: 0 } },
  { name: "Infinity protein", input: { calories: 100, protein: Infinity, carbs: 0, fat: 0 } },
  { name: "NaN macro", input: { calories: 100, protein: NaN, carbs: 0, fat: 0 } },
];

// Suggestion cases: only finite, non-negative results may be shown.
export const SUGGESTION_VECTORS = [
  {
    name: "a gap the macros can close yields three suggestions",
    input: { calories: 500, protein: 10, carbs: 20, fat: 5 },
    expectFields: ["protein", "carbs", "fat"],
  },
  {
    name: "fat already overruns the calories, so only fat can be corrected",
    input: { calories: 100, protein: 0, carbs: 0, fat: 50 },
    expectFields: ["fat"],
  },
];
