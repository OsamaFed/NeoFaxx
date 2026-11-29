import assert from "node:assert/strict";
import test from "node:test";
import { createServingState, servingReducer, isServingResize, type ServingUnit } from "../lib/nutrition/mealServing.ts";
import { isServingResize as backendResizeCheck } from "../../backend/src/utils/mealServing.js";

const macros = { calories: 335, protein: 8, carbs: 54, fat: 9 };

test("editing 100g to 200g scales nutrition and repeated edits use the original reference", () => {
  let state = createServingState(100, macros, { sodium: 123.45, fiber: 2.4 });
  state = servingReducer(state, { type: "amount", value: 200 });
  assert.deepEqual(state.macros, { calories: 670, protein: 16, carbs: 108, fat: 18 });
  assert.deepEqual(state.micros, { sodium: 246.9, fiber: 4.8 });
  state = servingReducer(state, { type: "amount", value: 150 });
  assert.deepEqual(state.macros, { calories: 503, protein: 12, carbs: 81, fat: 13.5 });
  state = servingReducer(state, { type: "amount", value: 100 });
  assert.deepEqual(state.macros, macros);
  assert.deepEqual(state.micros, { sodium: 123.45, fiber: 2.4 });
});

test("reopening a saved 200g meal scales from 200g rather than assuming 100g", () => {
  const saved = createServingState(200, { calories: 670, protein: 16, carbs: 108, fat: 18 });
  assert.deepEqual(servingReducer(saved, { type: "amount", value: 100 }).macros, macros);
});

test("manual corrections become the reference at the currently displayed amount", () => {
  let state = createServingState(100, macros, { fiber: 2 });
  state = servingReducer(state, { type: "amount", value: 200 });
  state = servingReducer(state, { type: "macro", key: "calories", value: 650 });
  state = servingReducer(state, { type: "micro", key: "fiber", value: 6 });
  state = servingReducer(state, { type: "amount", value: 100 });
  assert.equal(state.macros.calories, 325);
  assert.equal(state.macros.protein, 8);
  assert.equal(state.micros.fiber, 3);
});

test("clearing or zeroing the input temporarily does not erase nutrition or its reference", () => {
  let state = createServingState(100, macros);
  state = servingReducer(state, { type: "amount", value: "" });
  assert.deepEqual(state.macros, macros);
  state = servingReducer(state, { type: "amount", value: 0 });
  assert.deepEqual(state.macros, macros);
  state = servingReducer(state, { type: "amount", value: 200 });
  assert.equal(state.macros.calories, 670);
});

test("manual entry establishes its first quantity without assuming a base weight", () => {
  let state = createServingState("", macros);
  state = servingReducer(state, { type: "amount", value: 200 });
  assert.deepEqual(state.macros, macros);
  state = servingReducer(state, { type: "amount", value: 100 });
  assert.equal(state.macros.calories, 168);
});

test("legacy meals use one relative serving and accept fractional portions", () => {
  const legacy = createServingState(1, macros);
  const half = servingReducer(legacy, { type: "amount", value: 0.5 });
  assert.deepEqual(half.macros, { calories: 168, protein: 4, carbs: 27, fat: 4.5 });
});

test("typing a manual meal's first weight keeps the entered totals", () => {
  let state = createServingState("", macros);
  for (const value of [1, 10, 100]) {
    state = servingReducer(state, { type: "amount", value, rescale: false });
    assert.deepEqual(state.macros, macros);
  }
  // When reopened for editing, that quantity is the reference for resizing.
  const reopened = createServingState(state.amount, state.macros);
  assert.equal(servingReducer(reopened, { type: "amount", value: 200 }).macros.calories, 670);
});

test("frontend and backend agree on exact resizes, decimals, legacy servings, and rejected composition changes", () => {
  for (const serving of [
    { serving_size: 100, serving_unit: "g" as ServingUnit },
    { serving_size: 250, serving_unit: "ml" as ServingUnit },
    { serving_size: 1.5, serving_unit: "serving" as ServingUnit },
    { serving_size: null, serving_unit: null },
  ]) {
    const baseSize = serving.serving_size ?? 1;
    const base = { calories: 335, protein: 8.27, carbs: 54.32, fat: 9.14, ...serving };
    for (const factor of [0.5, 1, 1.333, 2, 3]) {
      const size = baseSize * factor;
      const { macros: computed } = servingReducer(createServingState(baseSize, base), { type: "amount", value: size });
      const next = {
        calories: Number(computed.calories), protein: Number(computed.protein),
        carbs: Number(computed.carbs), fat: Number(computed.fat),
        serving_size: size, serving_unit: serving.serving_unit ?? "serving" as ServingUnit,
      };
      assert.equal(isServingResize(base, next), true);
      assert.equal(backendResizeCheck(base, next), true);
      for (const invalid of [
        { ...next, calories: next.calories + 1 },
        { ...next, protein: next.protein + 1 },
        { ...next, serving_size: 0 },
        { ...next, serving_size: null },
        { ...next, serving_unit: null },
        { ...next, serving_unit: (next.serving_unit === "g" ? "ml" : "g") as ServingUnit },
      ]) {
        assert.equal(isServingResize(base, invalid), false);
        assert.equal(backendResizeCheck(base, invalid), false);
      }
    }
  }
});
