import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCorrectionSuggestions,
  classifyMealConsistency,
  normalizeMealValues,
} from "../lib/nutrition/mealConsistency.ts";

// The submit gate's decision rule, exercised without React: given the values a
// form would submit, does it go straight through or open a dialog?

function gateDecision(values: { calories: number; protein: number; carbs: number; fat: number }) {
  return classifyMealConsistency(values).status;
}

test("normal values submit without a dialog", () => {
  assert.equal(gateDecision({ calories: 1000, protein: 225, carbs: 0, fat: 0 }), "normal");
});

test("warning values open the confirm dialog", () => {
  assert.equal(gateDecision({ calories: 1000, protein: 200, carbs: 0, fat: 0 }), "warning");
});

test("blocked values open the blocked dialog with no save path", () => {
  assert.equal(gateDecision({ calories: 1000, protein: 0, carbs: 0, fat: 139 }), "blocked");
});

test("a calorie-only quick add never prompts", () => {
  assert.equal(gateDecision({ calories: 250, protein: 0, carbs: 0, fat: 0 }), "normal");
});

test("the confirmation snapshot carries the flag and the original values", () => {
  // Mirrors what claimConfirmation() does: copy the submitted FormData and add
  // the one-shot flag. The nutrition values must survive unchanged.
  const submitted = new FormData();
  submitted.set("name", "Oats");
  submitted.set("calories", "1000");
  submitted.set("protein", "200");
  submitted.set("carbs", "0");
  submitted.set("fat", "0");

  const confirmed = new FormData();
  for (const [key, value] of submitted.entries()) confirmed.append(key, value);
  confirmed.set("confirmMismatch", "true");

  assert.equal(confirmed.get("confirmMismatch"), "true");
  assert.equal(confirmed.get("calories"), "1000");
  assert.equal(confirmed.get("protein"), "200");
  // The original is untouched, so a second press cannot inherit the flag.
  assert.equal(submitted.get("confirmMismatch"), null);
});

test("suggestions never go negative and always reconcile the values", () => {
  const values = normalizeMealValues({ calories: 600, protein: 20, carbs: 40, fat: 10 });
  for (const suggestion of buildCorrectionSuggestions(values)) {
    assert.ok(suggestion.grams >= 0);
    const applied = { ...values, [suggestion.field]: suggestion.grams };
    assert.equal(classifyMealConsistency(applied).status, "normal");
  }
});
