import assert from "node:assert/strict";
import test from "node:test";

import { validateBody } from "../src/middleware/validate.js";
import {
  createMealSchema,
  updateMealSchema,
  createGoalsSchema,
  updateGoalsSchema,
} from "../src/schemas/foodSchemas.js";

// validateBody is pure middleware, so a hand-rolled req/res pair is enough.
// `next` is the assertion point: if it runs, the body was accepted.
function run(schema, body) {
  const req = { body };
  let nextCalled = false;
  let status = null;
  let response = null;

  const res = {
    status(code) {
      status = code;
      return this;
    },
    json(payload) {
      response = payload;
      return this;
    },
  };

  validateBody(schema)(req, res, () => {
    nextCalled = true;
  });

  return { req, nextCalled, status, body: response };
}

const OVERFLOW = 1e12;

test("createMealSchema rejects values that would overflow the numeric columns", () => {
  for (const body of [
    { name: "A", calories: OVERFLOW },
    { name: "A", calories: 100, protein: OVERFLOW },
    { name: "A", calories: 100, carbs: OVERFLOW },
    { name: "A", calories: 100, fat: OVERFLOW },
    // Consistent with 2.1e9 kcal, so validateMacros accepts it — the overflow
    // only becomes visible at the column, which is exactly the case to bound.
    { name: "A", calories: 2.1e9, protein: 525e6 },
  ]) {
    const { nextCalled, status } = run(createMealSchema, body);
    assert.equal(nextCalled, false, `expected ${JSON.stringify(body)} to be rejected`);
    assert.equal(status, 400);
  }
});

test("createMealSchema still accepts a realistic meal", () => {
  const { req, nextCalled } = run(createMealSchema, { name: "Oats", calories: 420, protein: 18.5, carbs: 60, fat: 9 });
  assert.equal(nextCalled, true);
  assert.equal(req.body.protein, 18.5);
});

test("meal creation accepts real leap/local dates and rejects impossible or year-zero dates", () => {
  for (const date of ["2024-02-29", "0001-01-01", "0099-12-31"]) {
    assert.equal(createMealSchema.safeParse({ name: "Meal", calories: 100, date }).success, true, date);
  }
  for (const date of ["2023-02-29", "2024-04-31", "0000-01-01"]) {
    assert.equal(createMealSchema.safeParse({ name: "Meal", calories: 100, date }).success, false, date);
  }
  assert.equal(createMealSchema.safeParse({ name: "Meal", calories: 100 }).success, true);
});

test("createMealSchema accepts a value right at the ceiling and rejects one past it", () => {
  assert.equal(run(createMealSchema, { name: "Big", calories: 20_000 }).nextCalled, true);
  assert.equal(run(createMealSchema, { name: "Big", calories: 20_000, protein: 5_000 }).nextCalled, true);
  assert.equal(run(createMealSchema, { name: "Too big", calories: 20_001 }).nextCalled, false);
  assert.equal(run(createMealSchema, { name: "Too big", calories: 100, protein: 5_001 }).nextCalled, false);
});

test("updateMealSchema rejects overflowing partial updates", () => {
  for (const body of [{ calories: OVERFLOW }, { protein: OVERFLOW }, { carbs: OVERFLOW }, { fat: OVERFLOW }]) {
    const { nextCalled, status } = run(updateMealSchema, body);
    assert.equal(nextCalled, false, `expected ${JSON.stringify(body)} to be rejected`);
    assert.equal(status, 400);
  }
});

test("updateMealSchema still accepts a realistic partial update", () => {
  const { req, nextCalled } = run(updateMealSchema, { protein: 31 });
  assert.equal(nextCalled, true);
  assert.equal(req.body.protein, 31);
});

test("createGoalsSchema rejects values that would overflow the numeric columns", () => {
  for (const body of [
    { calories: OVERFLOW },
    { calories: 2.1e9, protein: 525e6 },
    { calories: 20000, protein: OVERFLOW },
    { calories: 20000, carbs: OVERFLOW },
    { calories: 20000, fat: OVERFLOW },
  ]) {
    const { nextCalled, status } = run(createGoalsSchema, body);
    assert.equal(nextCalled, false, `expected ${JSON.stringify(body)} to be rejected`);
    assert.equal(status, 400);
  }
});

test("createGoalsSchema still accepts a calories-only goal", () => {
  const { req, nextCalled } = run(createGoalsSchema, { calories: 2400 });
  assert.equal(nextCalled, true);
  assert.equal(req.body.protein, 0);
});

test("updateGoalsSchema rejects overflowing partial updates", () => {
  for (const body of [{ calories: OVERFLOW }, { protein: OVERFLOW }, { carbs: OVERFLOW }, { fat: OVERFLOW }]) {
    const { nextCalled, status } = run(updateGoalsSchema, body);
    assert.equal(nextCalled, false, `expected ${JSON.stringify(body)} to be rejected`);
    assert.equal(status, 400);
  }
});

test("updateGoalsSchema still accepts a realistic partial update", () => {
  const { req, nextCalled } = run(updateGoalsSchema, { calories: 2600 });
  assert.equal(nextCalled, true);
  assert.equal(req.body.calories, 2600);
});

test("createGoalsSchema accepts a value right at the ceiling and rejects one past it", () => {
  assert.equal(run(createGoalsSchema, { calories: 20_000 }).nextCalled, true);
  assert.equal(run(createGoalsSchema, { calories: 20_000, fat: 5_000 }).nextCalled, true);
  assert.equal(run(createGoalsSchema, { calories: 20_001 }).nextCalled, false);
  assert.equal(run(createGoalsSchema, { calories: 12_000, carbs: 5_001 }).nextCalled, false);
});

test("meal schemas accept all known micronutrients", () => {
  const micros = { fiber: 8, sodium: 420, vitaminD: 2.5, iron: 3, potassium: 700 };
  for (const schema of [createMealSchema, updateMealSchema]) {
    const body = schema === createMealSchema
      ? { name: "Bowl", calories: 500, micronutrients: micros }
      : { micronutrients: micros };
    const { req, nextCalled } = run(schema, body);
    assert.equal(nextCalled, true);
    assert.deepEqual(req.body.micronutrients, micros);
  }
});

test("meal schemas reject unknown micronutrient keys, negatives and absurd magnitudes", () => {
  const bad = [
    { fiber: 8, unknownVitamin: 1 },
    { sodium: -5 },
    { iron: 2e9 },
  ];
  for (const micronutrients of bad) {
    for (const schema of [createMealSchema, updateMealSchema]) {
      const body = schema === createMealSchema
        ? { name: "Bowl", calories: 500, micronutrients }
        : { micronutrients };
      const { nextCalled, status } = run(schema, body);
      assert.equal(nextCalled, false, `expected ${JSON.stringify(body)} to be rejected`);
      assert.equal(status, 400);
    }
  }
});

test("createMealSchema accepts scan source fields; token validity is enforced in the service", () => {
  const base = { name: "Bar", calories: 250, protein: 10, carbs: 30, fat: 8 };
  const withToken = run(createMealSchema, { ...base, source: "scan", scanToken: "x".repeat(100) });
  assert.equal(withToken.nextCalled, true);
  // A bare flag parses here (verifyScanToken rejects it in the service), but
  // an overlong token never reaches the service.
  assert.equal(run(createMealSchema, { ...base, source: "scan" }).nextCalled, true);
  assert.equal(run(createMealSchema, { ...base, source: "scan", scanToken: "x".repeat(2001) }).nextCalled, false);
  assert.equal(run(createMealSchema, { ...base, source: "typed" }).nextCalled, false);
});

// --- Calorie/macro consistency fields --------------------------------------

test("createMealSchema accepts the one-shot confirm flag", () => {
  const parsed = createMealSchema.parse({ name: "Oats", calories: 1000, confirmMismatch: true });
  assert.equal(parsed.confirmMismatch, true);
});

test("updateMealSchema accepts the one-shot confirm flag", () => {
  const parsed = updateMealSchema.parse({ calories: 1000, confirmMismatch: true });
  assert.equal(parsed.confirmMismatch, true);
});

test("a client-sent validation_status is stripped, never trusted", () => {
  const parsed = createMealSchema.parse({
    name: "Oats",
    calories: 1000,
    validation_status: "normal",
  });
  assert.equal("validation_status" in parsed, false);
});

test("non-integer calories are rejected rather than reaching Postgres", () => {
  assert.throws(() => createMealSchema.parse({ name: "Oats", calories: 1000.5 }));
});
