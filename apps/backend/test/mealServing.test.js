import assert from "node:assert/strict";
import test, { mock } from "node:test";
import { db } from "../src/config/db.js";
import { clearCache } from "../src/utils/cache.js";
import { createMealSchema, updateMealSchema } from "../src/schemas/foodSchemas.js";
import { addMeal, editMeal, getDayData } from "../src/services/mealsService.js";

const bread = { name: "Bread", calories: 260, protein: 9, carbs: 47, fat: 4 };

test("create and edit retain the serving size and unit", () => {
  const serving = { serving_size: 100, serving_unit: "g" };
  assert.deepEqual(createMealSchema.parse({ ...bread, ...serving }), { ...bread, ...serving });
  assert.deepEqual(updateMealSchema.parse(serving), serving);
  assert.deepEqual(updateMealSchema.parse({ serving_size: null, serving_unit: null }), {
    serving_size: null, serving_unit: null,
  });
  assert.equal(createMealSchema.safeParse(bread).success, true);
});

test("servings must be positive, bounded, and paired with a supported unit", () => {
  for (const invalid of [
    { serving_size: 0, serving_unit: "g" },
    { serving_size: -1, serving_unit: "g" },
    { serving_size: 5001, serving_unit: "g" },
    { serving_size: Infinity, serving_unit: "g" },
    { serving_size: 100 },
    { serving_unit: "g" },
    { serving_size: 100, serving_unit: null },
    { serving_size: null, serving_unit: "g" },
    { serving_size: 100, serving_unit: "kg" },
  ]) {
    assert.equal(createMealSchema.safeParse({ ...bread, ...invalid }).success, false, JSON.stringify(invalid));
    assert.equal(updateMealSchema.safeParse(invalid).success, false, JSON.stringify(invalid));
  }
  assert.equal(updateMealSchema.safeParse({ serving_size: 0.5, serving_unit: "serving" }).success, true);
});

test("save, resize, and read back retain the new serving and invalidate day totals", async (t) => {
  t.after(() => { mock.restoreAll(); clearCache(); });
  clearCache();
  let stored;
  mock.method(db, "one", async (query, values) => {
    const columns = query.match(/INSERT INTO meals \(([^)]+)\)/)[1].split(", ");
    stored = { id: 1, ...Object.fromEntries(columns.map((key, i) => [key, values[i]])) };
    return { ...stored };
  });
  mock.method(db, "any", async () => [{ ...stored }]);
  mock.method(db, "oneOrNone", async (query, values) => {
    if (query.includes("goals")) return { calories: 2000, protein: 100, carbs: 250, fat: 60 };
    if (query.startsWith("UPDATE")) {
      assert.deepEqual(values.slice(-2), [1, 7]);
      for (const match of query.matchAll(/(\w+) = \$(\d+)/g)) {
        if (!["id", "user_id"].includes(match[1])) stored[match[1]] = values[Number(match[2]) - 1];
      }
    }
    return { ...stored };
  });

  const created = await addMeal(7, createMealSchema.parse({
    ...bread, date: "2026-11-11", serving_size: 100, serving_unit: "g",
  }));
  assert.equal(created.serving_size, 100);
  assert.equal(created.serving_unit, "g");
  assert.equal((await getDayData(7, "2026-11-11")).stats.calories.consumed, 260);

  const updated = await editMeal(1, 7, updateMealSchema.parse({
    calories: 520, protein: 18, carbs: 94, fat: 8, serving_size: 200, serving_unit: "g",
  }));
  assert.equal(updated.serving_size, 200);
  assert.equal(updated.serving_unit, "g");
  const day = await getDayData(7, "2026-11-11");
  assert.equal(day.meals[0].serving_size, 200);
  assert.equal(day.stats.calories.consumed, 520);
  assert.equal(day.stats.protein.consumed, 18);
});

test("resizing a saved label preserves its composition even when the label has a calorie mismatch", async (t) => {
  t.after(() => { mock.restoreAll(); clearCache(); });
  const existing = {
    calories: 1000, protein: 0, carbs: 0, fat: 139,
    serving_size: 100, serving_unit: "g", validation_status: "warning",
  };
  const updates = [];
  mock.method(db, "oneOrNone", async (query, values) => {
    if (query.startsWith("UPDATE")) updates.push({ query, values });
    return { id: 1, ...existing };
  });
  await editMeal(1, 7, updateMealSchema.parse({
    calories: 2000, protein: 0, carbs: 0, fat: 278,
    serving_size: 200, serving_unit: "g",
  }));
  assert.equal(updates.length, 1);
  assert.ok(updates[0].values.includes("warning"));

  // Supplying a size must not exempt composition changes or a different unit.
  for (const change of [{ fat: 300 }, { serving_unit: "ml" }]) {
    await assert.rejects(() => editMeal(1, 7, updateMealSchema.parse({
      calories: 2000, protein: 0, carbs: 0, fat: 278,
      serving_size: 200, serving_unit: "g", ...change,
    })), (error) => error.code === "MEAL_BLOCKED");
  }
  assert.equal(updates.length, 1);
});

test("legacy meals resize relative to one serving without inventing a weight", async (t) => {
  t.after(() => { mock.restoreAll(); clearCache(); });
  const existing = { calories: 1000, protein: 0, carbs: 0, fat: 139, serving_size: null, serving_unit: null };
  let updated = false;
  mock.method(db, "oneOrNone", async (query) => {
    if (query.startsWith("UPDATE")) updated = true;
    return { id: 1, ...existing };
  });
  const doubled = { calories: 2000, protein: 0, carbs: 0, fat: 278, serving_size: 2, serving_unit: "serving" };
  await editMeal(1, 7, updateMealSchema.parse(doubled));
  assert.equal(updated, true);
  await assert.rejects(() => editMeal(1, 7, updateMealSchema.parse({ ...doubled, serving_unit: "g" })),
    (error) => error.code === "MEAL_BLOCKED");
});

test("quick creation and metadata-omitting edits remain compatible", async (t) => {
  t.after(() => { mock.restoreAll(); clearCache(); });
  mock.method(db, "one", async (_query, values) => {
    assert.equal(values[9], null);
    assert.equal(values[10], null);
    return { id: 1 };
  });
  await addMeal(7, createMealSchema.parse(bread));
  mock.method(db, "oneOrNone", async (query) => {
    assert.ok(!query.includes("serving_size"));
    assert.ok(!query.includes("serving_unit"));
    return { id: 1, ...bread };
  });
  await editMeal(1, 7, updateMealSchema.parse({ name: "Renamed bread" }));
});
