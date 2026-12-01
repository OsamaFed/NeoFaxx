import assert from "node:assert/strict";
import test from "node:test";
import * as backend from "../../backend/src/utils/recipeNutrition.js";
import {
  changeIngredientMacro, changeIngredientQuantity, createIngredientDraft,
  ingredientFromDraft, macrosWithinBounds, recipeErrorKey, resizeIngredient,
  scaleRecipeTotals, sumRecipeIngredients, type RecipeIngredient, type IngredientDraft,
  recipeServingReducer,
} from "../lib/nutrition/recipes.ts";
import { createServingState } from "../lib/nutrition/mealServing.ts";

const label: RecipeIngredient = {
  name: "Barcode food", quantity: 100, unit: "g",
  calories: 123.4, protein: 3.2, carbs: 20.12, fat: 2.51,
};
const nutrition = ({ calories, protein, carbs, fat }: RecipeIngredient) => ({ calories, protein, carbs, fat });

test("manual initial amount describes entered nutrition, rather than scaling each typed digit", () => {
  let draft: IngredientDraft = { ...createIngredientDraft(), name: "Rice", calories: 320, protein: 6, carbs: 70, fat: 2 };
  for (const quantity of [2, 25, 250]) draft = changeIngredientQuantity(draft, quantity, false);
  assert.equal(draft.calories, 320);
  assert.equal(draft.basis, null);
  const saved = ingredientFromDraft(draft);
  assert.deepEqual(saved.basis, { quantity: 250, calories: 320, protein: 6, carbs: 70, fat: 2 });
  assert.deepEqual(nutrition(resizeIngredient(saved, 125)), { calories: 160, protein: 3, carbs: 35, fat: 1 });
});

test("barcode per-100g fractional calories scale once and retain their unrounded persisted reference", () => {
  const original = structuredClone(label);
  const at250 = resizeIngredient(label, 250);
  assert.deepEqual(nutrition(at250), { calories: 309, protein: 8, carbs: 50.3, fat: 6.28 });
  assert.deepEqual(at250.basis, { quantity: 100, calories: 123.4, protein: 3.2, carbs: 20.12, fat: 2.51 });
  // Simulate storage, reopening the editor, and many round trips through small amounts.
  let reopened = ingredientFromDraft(createIngredientDraft(JSON.parse(JSON.stringify(at250))));
  for (let i = 0; i < 20; i++) reopened = resizeIngredient(resizeIngredient(reopened, 1), 250);
  assert.deepEqual(reopened, at250);
  assert.deepEqual(nutrition(resizeIngredient(reopened, 100)), { calories: 123, protein: 3.2, carbs: 20.12, fat: 2.51 });
  assert.deepEqual(label, original, "resizing must not mutate the input");
});

test("clearing or zeroing an established quantity preserves the reference for the next valid amount", () => {
  const draft = createIngredientDraft(resizeIngredient(label, 250));
  for (const empty of ["", 0] as const) {
    const cleared = changeIngredientQuantity(draft, empty);
    assert.equal(cleared.quantity, empty);
    assert.deepEqual(cleared.basis, draft.basis);
    const restored = changeIngredientQuantity(cleared, 50);
    assert.equal(restored.calories, 62);
    assert.equal(restored.protein, 1.6);
  }
});

test("a nutrition correction rebases at the current quantity, not the old barcode amount", () => {
  const draft = createIngredientDraft(resizeIngredient(label, 250));
  const corrected = changeIngredientMacro(draft, "calories", 400);
  assert.equal(corrected.basis, null);
  const resized = changeIngredientQuantity(corrected, 125);
  assert.equal(resized.calories, 200);
  assert.equal(resized.protein, 4);
  assert.equal(resized.basis?.quantity, 250);
  assert.equal(resized.basis?.calories, 400);
});

test("photo nutrition is one labeled serving and can be halved without inventing grams", () => {
  const photo: RecipeIngredient = { name: "Soup", quantity: 1, unit: "serving", calories: 151, protein: 5.5, carbs: 20, fat: 4.2 };
  const half = ingredientFromDraft(changeIngredientQuantity(createIngredientDraft(photo), 0.5));
  assert.equal(half.unit, "serving");
  assert.deepEqual(nutrition(half), { calories: 76, protein: 2.75, carbs: 10, fat: 2.1 });
  assert.deepEqual(nutrition(resizeIngredient(half, 1)), nutrition(photo));
});

test("mixed ingredient totals sum label calories, not calories inferred from 4/4/9", () => {
  const soup: RecipeIngredient = { name: "Soup", quantity: 1, unit: "serving", calories: 151, protein: 5.5, carbs: 20, fat: 4.2 };
  assert.deepEqual(sumRecipeIngredients([resizeIngredient(label, 250), soup]), {
    calories: 460, protein: 13.5, carbs: 70.3, fat: 10.48,
  });
  assert.deepEqual(sumRecipeIngredients([]), { calories: 0, protein: 0, carbs: 0, fat: 0 });
});

test("logged portions scale WHOLE totals before quantization, never a rounded per-serving preview", () => {
  const recipe = { calories: 101, protein: 1, carbs: 2, fat: 0.1, servings: 3 };
  assert.deepEqual(scaleRecipeTotals(recipe, 1.5), { calories: 51, protein: 0.5, carbs: 1, fat: 0.05 });
  assert.deepEqual(scaleRecipeTotals(recipe, 2), { calories: 67, protein: 0.67, carbs: 1.33, fat: 0.07 });
  assert.deepEqual(scaleRecipeTotals(recipe, 0.01), { calories: 0, protein: 0, carbs: 0.01, fat: 0 });
  assert.deepEqual(scaleRecipeTotals({ calories: 1, protein: 0.01, carbs: 0, fat: 0, servings: 2 }, 3), {
    calories: 2, protein: 0.02, carbs: 0, fat: 0,
  });
});

test("nutrition bounds are inclusive and reject negative, nonfinite and over-limit numbers", () => {
  assert.equal(macrosWithinBounds({ calories: 20_000, protein: 5_000, carbs: 5_000, fat: 5_000 }), true);
  for (const key of ["calories", "protein", "carbs", "fat"] as const) {
    for (const value of [-0.01, NaN, Infinity, -Infinity, key === "calories" ? 20_001 : 5_000.01]) {
      assert.equal(macrosWithinBounds({ calories: 0, protein: 0, carbs: 0, fat: 0, [key]: value }), false, `${key}=${value}`);
    }
  }
});

test("preview and API agree at quantization boundaries and across repeated persisted ingredient resizes", () => {
  const boundary: RecipeIngredient = {
    name: "Half-rounding boundary", quantity: 29, unit: "g", calories: 50, protein: 0, carbs: 12.5, fat: 0,
    basis: { quantity: 100, calories: 50, protein: 0, carbs: 12.5, fat: 0 },
  };
  assert.equal(resizeIngredient(boundary, 29).calories, 15);
  assert.equal(resizeIngredient(boundary, 29).carbs, 3.63);
  assert.deepEqual(resizeIngredient(boundary, 29), backend.scaleRecipeIngredients([boundary])[0]);
  const boundaryDraft = changeIngredientQuantity(createIngredientDraft({ ...boundary, quantity: 100 }), 29);
  assert.deepEqual(nutrition(ingredientFromDraft(boundaryDraft)), nutrition(resizeIngredient(boundary, 29)));
  for (const protein of [3.33, 3.34, 0.01, 1.005]) {
    const ingredient = { ...label, protein };
    const resized = resizeIngredient(ingredient, 250);
    assert.deepEqual(resized, backend.scaleRecipeIngredients([ingredient], 2.5)[0]);
    const reopened = resizeIngredient(JSON.parse(JSON.stringify(resized)), 31);
    assert.deepEqual(reopened, backend.scaleRecipeIngredients([resized], 31 / 250)[0]);
    assert.deepEqual(sumRecipeIngredients([resized, reopened]), backend.recipeTotals([resized, reopened]));
  }
  for (const servings of [1, 2, 3, 100]) {
    for (const portions of [0.01, 0.5, 1, 1.5, 2, 3]) {
      const whole = { calories: 101, protein: 3.33, carbs: 0.01, fat: 1.005, servings };
      assert.deepEqual(scaleRecipeTotals(whole, portions), backend.scaleRecipeTotals(whole, portions / servings));
    }
  }
});

test("machine errors map to translation keys, with a safe localized fallback", () => {
  for (const [code, key] of Object.entries({
    RECIPE_BLOCKED: "recipeBlocked", MEAL_BLOCKED: "recipeBlocked", RECIPE_LIMIT: "recipeLimit",
    RECIPE_BOUNDS: "recipeBounds", RECIPE_NOT_FOUND: "recipeNotFound", RECIPE_INVALID: "recipeInvalid",
  })) assert.equal(recipeErrorKey(code), key);
  assert.equal(recipeErrorKey("provider leaked details"), "recipeActionError");
  assert.equal(recipeErrorKey(), "recipeActionError");
});

test("logged recipe meal resizing retains two-decimal macros, stable references and micronutrients", () => {
  const original = { calories: 101, protein: 8.27, carbs: 12.4, fat: 2.31 };
  const initial = createServingState(1, original, { fiber: 1.23, iron: "" });
  const enlarged = recipeServingReducer(initial, { type: "amount", value: 1.5 });
  assert.deepEqual(enlarged.macros, { calories: 152, protein: 12.41, carbs: 18.6, fat: 3.47 });
  assert.deepEqual(enlarged.macros, backend.scaleRecipeTotals(original, 1.5));
  assert.deepEqual(enlarged.micros, { fiber: 1.85, iron: "" });
  assert.equal(enlarged.reference, initial.reference);
  const small = recipeServingReducer(enlarged, { type: "amount", value: 0.01 });
  assert.deepEqual(small.macros, backend.scaleRecipeTotals(original, 0.01));
  const reverted = recipeServingReducer(small, { type: "amount", value: 1 });
  assert.deepEqual(reverted.macros, original);
  assert.deepEqual(reverted.micros, initial.micros);
  for (const value of ["", 0] as const) {
    const cleared = recipeServingReducer(enlarged, { type: "amount", value });
    assert.equal(cleared.reference, initial.reference);
    assert.deepEqual(cleared.macros, enlarged.macros);
    assert.deepEqual(recipeServingReducer(cleared, { type: "amount", value: 1 }).macros, original);
  }
});

test("recipe meal corrections establish a new reference while initial manual quantity never scales nutrition", () => {
  const initial = createServingState(1, { calories: 101, protein: 8.27, carbs: "", fat: 2.31 });
  const typed = recipeServingReducer(initial, { type: "amount", value: 250, rescale: false });
  assert.deepEqual(typed.macros, initial.macros);
  const edited = recipeServingReducer(typed, { type: "macro", key: "protein", value: 10.27 });
  assert.equal(edited.reference?.amount, 250);
  const half = recipeServingReducer(edited, { type: "amount", value: 125 });
  assert.deepEqual(half.macros, { calories: 51, protein: 5.14, carbs: "", fat: 1.16 });
});
