import assert from "node:assert/strict";
import test, { mock } from "node:test";

import { db } from "../src/config/db.js";
import { clearCache } from "../src/utils/cache.js";
import { getMealsRange, getMealHistory } from "../src/services/mealsService.js";

function stubMeals(meals = []) {
  let calls = 0;
  mock.method(db, "any", async () => {
    calls += 1;
    return meals;
  });
  return () => calls;
}

test("a valid range returns the meals and is cached per user", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const calls = stubMeals([{ id: 1, date: "2026-11-02", name: "Oats", calories: 300 }]);

  const first = await getMealsRange(7, "2026-11-02", "2026-11-08");
  const second = await getMealsRange(7, "2026-11-02", "2026-11-08");

  assert.deepEqual(first, second);
  assert.equal(first.length, 1);
  assert.equal(calls(), 1);
});

test("a range longer than 31 days is rejected before querying", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const calls = stubMeals();

  await assert.rejects(
    getMealsRange(7, "2026-10-01", "2026-11-08"),
    (error) => error.status === 400 && /31 days/.test(error.message)
  );
  assert.equal(calls(), 0);
});

test("a reversed range is rejected before querying", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const calls = stubMeals();

  await assert.rejects(
    getMealsRange(7, "2026-11-08", "2026-11-02"),
    (error) => error.status === 400
  );
  assert.equal(calls(), 0);
});

function stubHistoryPage(mealsByDate) {
  const calls = { count: 0 };
  mock.method(db, "any", async (_query, values) => {
    calls.count += 1;
    const beforeDate = values[1];
    const dayLimit = values[2];
    const dates = Object.keys(mealsByDate)
      .filter((date) => !beforeDate || date < beforeDate)
      .sort((a, b) => (a < b ? 1 : -1))
      .slice(0, dayLimit);
    const result = [];
    for (const date of dates) {
      for (const meal of mealsByDate[date]) result.push(meal);
    }
    return result;
  });
  return calls;
}

test("getMealHistory returns one page of the newest meals and the next cursor", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const mealsByDate = {
    "2026-11-08": [{ id: 3, date: "2026-11-08", name: "Dinner", calories: 500 }],
    "2026-11-07": [{ id: 2, date: "2026-11-07", name: "Lunch", calories: 400 }],
    "2026-11-06": [{ id: 1, date: "2026-11-06", name: "Breakfast", calories: 300 }],
  };
  const calls = stubHistoryPage(mealsByDate);

  const first = await getMealHistory(7, null, 2);

  // Two newest days requested, but the page fetch asks for one extra day so the
  // caller can decide whether another page exists.
  assert.equal(calls.count, 1);
  assert.deepEqual(first.meals.map((meal) => meal.id), [3, 2]);
  assert.equal(first.nextCursor, "2026-11-07");

  // The next page resumes strictly before the cursor, skipping the kept days.
  const second = await getMealHistory(7, "2026-11-07", 2);
  assert.deepEqual(second.meals.map((meal) => meal.id), [1]);
  assert.equal(second.nextCursor, null);
});

test("getMealHistory returns no cursor when the newest days hold fewer meals than the limit", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  stubHistoryPage({
    "2026-11-08": [{ id: 1, date: "2026-11-08", name: "Dinner", calories: 500 }],
  });

  const first = await getMealHistory(7, null, 10);

  assert.deepEqual(first.meals.map((meal) => meal.id), [1]);
  assert.equal(first.nextCursor, null);
});

test("getMealHistory caps the day limit at 31 before querying", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const calls = stubHistoryPage({});

  const first = await getMealHistory(7, null, 999);
  assert.equal(first.meals.length, 0);
  assert.equal(first.nextCursor, null);
  assert.equal(calls.count, 1);
});
