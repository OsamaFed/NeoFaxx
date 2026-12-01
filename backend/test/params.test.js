import assert from "node:assert/strict";
import test from "node:test";

import { validateParams } from "../src/middleware/validate.js";
import {
  idParamSchema,
  dateParamSchema,
  dateRangeParamSchema,
  mealHistoryQuerySchema,
  barcodeParamSchema,
} from "../src/schemas/foodSchemas.js";

// validateParams is pure middleware, so a hand-rolled req/res pair is enough.
// `next` is the assertion point: if it runs, the params were accepted.
function run(schema, params) {
  const req = { params };
  let nextCalled = false;
  let status = null;
  let body = null;

  const res = {
    status(code) {
      status = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    },
  };

  validateParams(schema)(req, res, () => {
    nextCalled = true;
  });

  return { req, nextCalled, status, body };
}

test("idParamSchema coerces a numeric string to a number", () => {
  const { req, nextCalled } = run(idParamSchema, { id: "42" });
  assert.equal(nextCalled, true);
  assert.equal(req.params.id, 42);
});

test("idParamSchema rejects a non-numeric id instead of letting Postgres fail", () => {
  const { nextCalled, status, body } = run(idParamSchema, { id: "abc" });
  assert.equal(nextCalled, false);
  assert.equal(status, 400);
  assert.equal(body.status, "error");
  assert.ok(Array.isArray(body.errors));
});

test("idParamSchema rejects zero, negative and fractional ids", () => {
  for (const id of ["0", "-1", "1.5"]) {
    const { nextCalled } = run(idParamSchema, { id });
    assert.equal(nextCalled, false, `expected ${id} to be rejected`);
  }
});

test("dateParamSchema accepts a well-formed date and leaves it a string", () => {
  const { req, nextCalled } = run(dateParamSchema, { date: "2026-01-31" });
  assert.equal(nextCalled, true);
  assert.equal(req.params.date, "2026-01-31");
});

test("dateParamSchema allows an absent date for the optional-param routes", () => {
  const { nextCalled } = run(dateParamSchema, {});
  assert.equal(nextCalled, true);
});

test("dateParamSchema rejects a free-form string that would reach a date column", () => {
  const { nextCalled, status } = run(dateParamSchema, { date: "not-a-date" });
  assert.equal(nextCalled, false);
  assert.equal(status, 400);
});

test("dateParamSchema validates actual calendar days and rejects year zero", () => {
  for (const date of ["2024-02-29", "0001-01-01", "0099-12-31"]) {
    assert.equal(run(dateParamSchema, { date }).nextCalled, true, date);
  }
  for (const date of ["2023-02-29", "2024-04-31", "0000-01-01"]) {
    assert.equal(run(dateParamSchema, { date }).nextCalled, false, date);
  }
});

test("range and history date schemas reject impossible dates but retain real leap days", () => {
  assert.equal(dateRangeParamSchema.safeParse({ start: "2024-02-29", end: "2024-03-01" }).success, true);
  assert.equal(dateRangeParamSchema.safeParse({ start: "2024-02-30", end: "2024-03-01" }).success, false);
  assert.equal(dateRangeParamSchema.safeParse({ start: "0000-01-01", end: "0001-01-01" }).success, false);
  assert.equal(mealHistoryQuerySchema.safeParse({ cursor: "2024-02-29" }).success, true);
  assert.equal(mealHistoryQuerySchema.safeParse({ cursor: "2023-02-29" }).success, false);
  assert.equal(mealHistoryQuerySchema.safeParse({ cursor: "0000-01-01" }).success, false);
  assert.equal(mealHistoryQuerySchema.safeParse({}).success, true);
});

test("barcodeParamSchema accepts 8 to 14 digits", () => {
  for (const barcode of ["12345678", "12345678901234"]) {
    const { nextCalled } = run(barcodeParamSchema, { barcode });
    assert.equal(nextCalled, true, `expected ${barcode} to be accepted`);
  }
});

test("barcodeParamSchema rejects path and query injection attempts", () => {
  // These are the values that would otherwise be interpolated into the Open
  // Food Facts URL and used as a 24h cache key.
  for (const barcode of ["../../admin", "//evil.example.com/x", "x?y=1", "1234567", "123456789012345", "12 34"]) {
    const { nextCalled, status } = run(barcodeParamSchema, { barcode });
    assert.equal(nextCalled, false, `expected ${barcode} to be rejected`);
    assert.equal(status, 400);
  }
});
