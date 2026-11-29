import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCorrectionSuggestions,
  classifyMealConsistency,
  normalizeMealValues,
  resolveMealStatus,
} from "../src/utils/mealConsistency.js";
import {
  CONSISTENCY_VECTORS,
  INVALID_VECTORS,
  SUGGESTION_VECTORS,
} from "./mealConsistencyVectors.js";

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

for (const vector of INVALID_VECTORS) {
  test(`rejects: ${vector.name}`, () => {
    assert.throws(() => classifyMealConsistency(vector.input), /finite/);
  });
}

test("normalizes macros to two decimals before classifying", () => {
  const values = normalizeMealValues({ calories: 100, protein: "12.345", carbs: 0, fat: 0 });
  assert.equal(values.protein, 12.35);
  assert.equal(values.calories, 100);
});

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

test("a suggestion actually reconciles the values it is applied to", () => {
  const input = normalizeMealValues({ calories: 500, protein: 10, carbs: 20, fat: 5 });
  const [first] = buildCorrectionSuggestions(input);
  const applied = { ...input, [first.field]: first.grams };
  assert.equal(classifyMealConsistency(applied).status, "normal");
});

test("blocked values are rejected even when confirmed", () => {
  const consistency = classifyMealConsistency({ calories: 1000, protein: 0, carbs: 0, fat: 139 });
  assert.equal(consistency.status, "blocked");
  assert.throws(
    () => resolveMealStatus(consistency, { confirmed: true }),
    (error) => error.code === "MEAL_BLOCKED" && error.status === 422
  );
});

test("a warning without confirmation is rejected with its numbers", () => {
  const consistency = classifyMealConsistency({ calories: 1000, protein: 200, carbs: 0, fat: 0 });
  assert.throws(
    () => resolveMealStatus(consistency),
    (error) =>
      error.code === "MEAL_CONFIRMATION_REQUIRED" &&
      error.details.differencePercent === 20 &&
      error.details.macroCalories === 800
  );
});

test("a confirmed warning saves as warning, never as normal", () => {
  const consistency = classifyMealConsistency({ calories: 1000, protein: 200, carbs: 0, fat: 0 });
  assert.equal(resolveMealStatus(consistency, { confirmed: true }), "warning");
});

test("scan saves are never blocked and never need confirmation", () => {
  const blocked = classifyMealConsistency({ calories: 1000, protein: 0, carbs: 0, fat: 139 });
  assert.equal(resolveMealStatus(blocked, { isScan: true }), "warning");

  const normal = classifyMealConsistency({ calories: 1000, protein: 225, carbs: 0, fat: 0 });
  assert.equal(resolveMealStatus(normal, { isScan: true }), "normal");
});
