import assert from "node:assert/strict";
import test from "node:test";
import jwt from "jsonwebtoken";

import { inferMissingMacro, macrosAreAllZero, validateMacros, verifyScanToken } from "../src/utils/validation.js";

test("accepts macros that agree with the calorie count", () => {
  const result = validateMacros(78, 10, 5, 2); // 40 + 20 + 18 = 78

  assert.equal(result.calories, 78);
  assert.equal(result.protein, 10);
});

test("accepts a calorie count with no macros supplied", () => {
  const result = validateMacros(2000, 0, 0, 0);

  assert.equal(result.calories, 2000);
  assert.equal(result.protein, 0);
});

test("still rejects a calorie count that contradicts the macros", () => {
  assert.throws(() => validateMacros(2000, 10, 10, 10), /does not match/);
});

test("rejects non-numeric input", () => {
  assert.throws(() => validateMacros("abc", 10, 10, 10), /must be numeric/);
});

test("backfills one missing macro from the others", () => {
  const result = inferMissingMacro("Oats", 100, null, 20, 2); // 20*4 + 2*9 = 98

  assert.equal(result.needsManualScan, false);
  assert.equal(result.calories, 100);
  assert.equal(result.protein, 0.5);
});

test("asks for a manual scan when two macros are missing", () => {
  const result = inferMissingMacro("Unknown", 100, null, null, 2);

  assert.equal(result.needsManualScan, true);
  assert.equal(result.protein, null);
  assert.equal(result.carbs, null);
});

test("asks for a manual scan when a backfill would go negative", () => {
  const result = inferMissingMacro("Oil", 100, null, 1, 30);

  assert.equal(result.needsManualScan, true);
  assert.equal(result.protein, null);
});

test("flags calories with all three macros at zero", () => {
  assert.equal(macrosAreAllZero({ calories: 220, protein: 0, carbs: 0, fat: 0 }), true);
});

test("does not flag macros that are actually present", () => {
  assert.equal(macrosAreAllZero({ calories: 220, protein: 10, carbs: 20, fat: 8 }), false);
});

test("does not flag zero macros below the calorie threshold", () => {
  assert.equal(macrosAreAllZero({ calories: 15, protein: 0, carbs: 0, fat: 0 }), false);
});

test("does not flag unknown macros as zero", () => {
  assert.equal(macrosAreAllZero({ calories: 220, protein: null, carbs: 0, fat: 0 }), false);
});

test("asks for a manual scan when every macro is reported as zero", () => {
  const result = inferMissingMacro("OFF Product", 220, 0, 0, 0);

  assert.equal(result.needsManualScan, true);
  assert.equal(result.calories, 220);
});

test("accepts a complete product whose macros are real", () => {
  const result = inferMissingMacro("Oats", 220, 10, 20, 8);

  assert.equal(result.needsManualScan, false);
});

process.env.JWT_SECRET ??= "test-scan-secret";

const SNAPSHOT = { calories: 250, protein: 10, carbs: 30, fat: 8 };

function scanToken(userId, snapshot, extra = {}) {
  return jwt.sign({ userId, jti: "scan-jti", type: "scan", snapshot, ...extra }, process.env.JWT_SECRET, {
    expiresIn: "10m",
  });
}

test("verifyScanToken accepts the exact scanned values", () => {
  const result = verifyScanToken(scanToken(7, SNAPSHOT), 7, { ...SNAPSHOT });
  assert.deepEqual(result, SNAPSHOT);
});

test("verifyScanToken accepts a serving rescale and small fixes", () => {
  // 100g logged as 200g: every value doubles, composition unchanged.
  assert.doesNotThrow(() =>
    verifyScanToken(scanToken(7, SNAPSHOT), 7, { calories: 500, protein: 20, carbs: 60, fat: 16 })
  );
  // A typo fix on one field stays within the leash.
  assert.doesNotThrow(() =>
    verifyScanToken(scanToken(7, SNAPSHOT), 7, { calories: 250, protein: 11, carbs: 30, fat: 8 })
  );
});

test("verifyScanToken rejects composition changes", () => {
  // Same calories, protein fabricated 5x: scales disagree.
  assert.throws(
    () => verifyScanToken(scanToken(7, SNAPSHOT), 7, { calories: 250, protein: 50, carbs: 30, fat: 8 }),
    /differ too much/
  );
});

test("verifyScanToken rejects wrong-user, expired, typeless and snapshotless tokens", () => {
  const token = scanToken(7, SNAPSHOT);
  assert.throws(() => verifyScanToken(token, 8, { ...SNAPSHOT }), /Invalid scan token/);
  assert.throws(() => verifyScanToken("not-a-token", 7, { ...SNAPSHOT }), /Invalid or expired/);
  const expired = jwt.sign(
    { userId: 7, jti: "old", type: "scan", snapshot: SNAPSHOT, exp: Math.floor(Date.now() / 1000) - 10 },
    process.env.JWT_SECRET
  );
  assert.throws(() => verifyScanToken(expired, 7, { ...SNAPSHOT }), /Invalid or expired/);
  const typeless = jwt.sign({ userId: 7, jti: "old", snapshot: SNAPSHOT }, process.env.JWT_SECRET);
  assert.throws(() => verifyScanToken(typeless, 7, { ...SNAPSHOT }), /Invalid scan token/);
  const noSnapshot = jwt.sign({ userId: 7, jti: "old", type: "scan" }, process.env.JWT_SECRET);
  assert.throws(() => verifyScanToken(noSnapshot, 7, { ...SNAPSHOT }), /Invalid scan token/);
});

test("verifyScanToken holds zero-baseline fields to an absolute floor", () => {
  const zeroProtein = scanToken(7, { calories: 100, protein: 0, carbs: 20, fat: 2 });
  assert.doesNotThrow(() =>
    verifyScanToken(zeroProtein, 7, { calories: 100, protein: 0.5, carbs: 20, fat: 2 })
  );
  assert.throws(
    () => verifyScanToken(zeroProtein, 7, { calories: 100, protein: 5, carbs: 20, fat: 2 }),
    /differ too much/
  );
});

test("verifyScanToken rejects non-numeric submitted values", () => {
  const token = scanToken(7, SNAPSHOT);
  assert.throws(() => verifyScanToken(token, 7, { ...SNAPSHOT, protein: "abc" }), /Invalid scan token/);
});
