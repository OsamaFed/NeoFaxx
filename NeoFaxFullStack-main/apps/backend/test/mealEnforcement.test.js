import assert from "node:assert/strict";
import test, { mock } from "node:test";

import { db } from "../src/config/db.js";
import { clearCache } from "../src/utils/cache.js";
import { addMeal, editMeal } from "../src/services/mealsService.js";

// Service-level enforcement: the API must refuse a warning-band save without
// confirmation and a blocked save always, regardless of what the client sends.

function stubInsert() {
  const calls = [];
  mock.method(db, "one", async (query, values) => {
    calls.push({ query, values });
    return { id: 1, validation_status: values[8] };
  });
  return calls;
}

function stubExisting(meal) {
  mock.method(db, "oneOrNone", async (query) => {
    if (query.includes("UPDATE")) return { id: 1, ...meal };
    return meal;
  });
}

test("a normal meal saves without confirmation and persists normal", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const calls = stubInsert();

  const meal = await addMeal(7, { name: "Oats", calories: 1000, protein: 225, carbs: 0, fat: 0 });

  assert.equal(meal.validation_status, "normal");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].values[8], "normal");
});

test("a warning-band meal without confirmation is refused and not inserted", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const calls = stubInsert();

  await assert.rejects(
    () => addMeal(7, { name: "Oats", calories: 1000, protein: 200, carbs: 0, fat: 0 }),
    (error) => error.code === "MEAL_CONFIRMATION_REQUIRED" && error.status === 422
  );
  assert.equal(calls.length, 0);
});

test("a confirmed warning-band meal saves unchanged with status warning", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const calls = stubInsert();

  const meal = await addMeal(7, {
    name: "Oats",
    calories: 1000,
    protein: 200,
    carbs: 0,
    fat: 0,
    confirmMismatch: true,
  });

  assert.equal(meal.validation_status, "warning");
  // Save anyway must never rewrite the nutrition the user entered.
  assert.equal(calls[0].values[2], 1000);
  assert.equal(calls[0].values[3], 200);
});

test("a blocked meal is refused even with confirmation", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const calls = stubInsert();

  await assert.rejects(
    () => addMeal(7, { name: "Oats", calories: 1000, protein: 0, carbs: 0, fat: 139, confirmMismatch: true }),
    (error) => error.code === "MEAL_BLOCKED" && error.status === 422
  );
  assert.equal(calls.length, 0);
});

test("a client-sent validation_status is ignored", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const calls = stubInsert();

  // The schema does not accept this key, so it never reaches the service; the
  // service also never reads it. A blocked-shaped save stays blocked.
  await assert.rejects(
    () =>
      addMeal(7, {
        name: "Oats",
        calories: 1000,
        protein: 0,
        carbs: 0,
        fat: 139,
        validation_status: "normal",
        confirmMismatch: true,
      }),
    (error) => error.code === "MEAL_BLOCKED"
  );
  assert.equal(calls.length, 0);
});

test("a name-only edit keeps the stored status and skips validation", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  stubExisting({ name: "Oats", calories: 1000, protein: "200.00", carbs: "0.00", fat: "0.00", validation_status: "warning" });
  const updates = [];
  mock.method(db, "oneOrNone", async (query, values) => {
    if (query.includes("UPDATE")) {
      updates.push({ query, values });
      return { id: 1, validation_status: "warning" };
    }
    return { name: "Oats", calories: 1000, protein: "200.00", carbs: "0.00", fat: "0.00", validation_status: "warning" };
  });

  // The edit form posts all four values even for a rename; they are unchanged.
  await editMeal(1, 7, { name: "Oats and milk", calories: 1000, protein: 200, carbs: 0, fat: 0 });

  assert.equal(updates.length, 1);
  assert.ok(!updates[0].query.includes("validation_status"), "status must not be rewritten");
});

test("editing a warning into the normal band clears the status", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const updates = [];
  mock.method(db, "oneOrNone", async (query, values) => {
    if (query.includes("UPDATE")) {
      updates.push({ query, values });
      return { id: 1 };
    }
    return { name: "Oats", calories: 1000, protein: "200.00", carbs: "0.00", fat: "0.00", validation_status: "warning" };
  });

  await editMeal(1, 7, { calories: 1000, protein: 225, carbs: 0, fat: 0 });

  assert.ok(updates[0].query.includes("validation_status"));
  assert.ok(updates[0].values.includes("normal"));
});

test("editing into the blocked band refuses the update", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  let updated = false;
  mock.method(db, "oneOrNone", async (query) => {
    if (query.includes("UPDATE")) {
      updated = true;
      return { id: 1 };
    }
    return { name: "Oats", calories: 1000, protein: "225.00", carbs: "0.00", fat: "0.00", validation_status: "normal" };
  });

  await assert.rejects(
    () => editMeal(1, 7, { calories: 1000, protein: 0, carbs: 0, fat: 139 }),
    (error) => error.code === "MEAL_BLOCKED"
  );
  assert.equal(updated, false);
});

test("editing a normal meal into the warning band requires confirmation", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  mock.method(db, "oneOrNone", async (query) => {
    if (query.includes("UPDATE")) return { id: 1 };
    return { name: "Oats", calories: 1000, protein: "225.00", carbs: "0.00", fat: "0.00", validation_status: "normal" };
  });

  await assert.rejects(
    () => editMeal(1, 7, { calories: 1000, protein: 200, carbs: 0, fat: 0 }),
    (error) => error.code === "MEAL_CONFIRMATION_REQUIRED"
  );
});

// --- Scan-sourced saves ----------------------------------------------------

test("a scan save with a valid token is never blocked, even above 20%", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const jwt = (await import("jsonwebtoken")).default;
  const snapshot = { calories: 1000, protein: 0, carbs: 0, fat: 139 };
  const token = jwt.sign({ type: "scan", userId: 7, snapshot }, process.env.JWT_SECRET, { expiresIn: "1h" });
  const calls = stubInsert();

  const meal = await addMeal(7, {
    name: "Scanned",
    calories: 1000,
    protein: 0,
    carbs: 0,
    fat: 139,
    source: "scan",
    scanToken: token,
  });

  assert.equal(meal.validation_status, "warning");
  assert.equal(calls.length, 1);
});

test("a scan save with a bad token is still rejected", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const calls = stubInsert();

  await assert.rejects(
    () =>
      addMeal(7, {
        name: "Scanned",
        calories: 1000,
        protein: 0,
        carbs: 0,
        fat: 139,
        source: "scan",
        scanToken: "not-a-real-token",
      }),
    /Invalid or expired scan token/
  );
  assert.equal(calls.length, 0);
});

test("a scan save whose values drift from the snapshot is still rejected", async (t) => {
  t.afterEach(() => {
    mock.restoreAll();
    clearCache();
  });
  clearCache();
  const jwt = (await import("jsonwebtoken")).default;
  const snapshot = { calories: 100, protein: 10, carbs: 10, fat: 5 };
  const token = jwt.sign({ type: "scan", userId: 7, snapshot }, process.env.JWT_SECRET, { expiresIn: "1h" });
  const calls = stubInsert();

  await assert.rejects(
    () =>
      addMeal(7, {
        name: "Scanned",
        calories: 900,
        protein: 90,
        carbs: 10,
        fat: 5,
        source: "scan",
        scanToken: token,
      }),
    /differ too much/
  );
  assert.equal(calls.length, 0);
});
