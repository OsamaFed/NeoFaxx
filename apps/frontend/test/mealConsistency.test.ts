import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCorrectionSuggestions,
  classifyMealConsistency,
  normalizeMealValues,
} from "../lib/nutrition/mealConsistency.ts";
import {
  CONSISTENCY_VECTORS,
  SUGGESTION_VECTORS,
} from "../../backend/test/mealConsistencyVectors.js";

// These run the same table as apps/backend/test/mealConsistency.test.js. A drift between
// the two implementations fails here or there, never silently in production.

for (const vector of CONSISTENCY_VECTORS) {
  test(`classifies: ${vector.name}`, () => {
    const result = classifyMealConsistency(vector.input);
    assert.equal(result.status, vector.status);
    if (vector.percent !== undefined) {
      assert.ok(
        Math.abs(result.differencePercent - vector.percent) < 1e-9,
        `expected ${vector.percent}%, got ${result.differencePercent}%`
      );
    }
  });
}

for (const vector of SUGGESTION_VECTORS) {
  test(`suggestions: ${vector.name}`, () => {
    const suggestions = buildCorrectionSuggestions(normalizeMealValues(vector.input));
    assert.deepEqual(suggestions.map((s) => s.field), vector.expectFields);
    for (const suggestion of suggestions) {
      assert.ok(Number.isFinite(suggestion.grams));
      assert.ok(suggestion.grams >= 0);
    }
  });
}

test("the frontend and backend agree on every vector's exact numbers", () => {
  for (const vector of CONSISTENCY_VECTORS) {
    const result = classifyMealConsistency(vector.input);
    // Recomputed here from the shared formula, so a change to the energy
    // factors on one side only is caught even when the status still matches.
    const values = normalizeMealValues(vector.input);
    const macro = values.protein * 4 + values.carbs * 4 + values.fat * 9;
    assert.equal(result.macroCalories, macro, vector.name);
    assert.equal(result.differenceKcal, Math.abs(values.calories - macro), vector.name);
  }
});
