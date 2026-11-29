import assert from "node:assert/strict";
import test from "node:test";

import { validateBody } from "../src/middleware/validate.js";
import { registerSchema, deleteAccountSchema } from "../src/schemas/authSchemas.js";

// validateBody is pure middleware, so a hand-rolled req/res pair is enough,
// same as foodSchemas.test.js: `next` is the assertion point — if it runs, the
// body was accepted.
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

const account = { name: "Ada", email: "ada@example.com", password: "password123" };

// /auth/register writes the same goals row as POST /goals, so the two doors
// have to agree. Anything accepted here and rejected there becomes a goal the
// user can never re-save, and anything past the column limit answers 500
// instead of 400 — see the comment at the top of foodSchemas.js.
test("registerSchema enforces the same goals ceilings as createGoalsSchema", () => {
  const overCeiling = [
    { protein: 5_001 },
    { carbs: 5_001 },
    { fat: 5_001 },
    { calories: 20_001 },
    // Calories alone, macros left at their default of 0: validateMacros skips
    // the comparison entirely when no macros are set, so nothing downstream
    // bounds this value either.
    { calories: 3e9 },
    // Arithmetically consistent with 2.1e9 kcal, so validateMacros waves it
    // through — the overflow only surfaces at the column.
    { calories: 2.1e9, protein: 525e6 },
  ];

  for (const extra of overCeiling) {
    const { nextCalled, status } = run(registerSchema, { ...account, ...extra });
    assert.equal(nextCalled, false, `expected ${JSON.stringify(extra)} to be rejected`);
    assert.equal(status, 400);
  }

  // Rejecting the oversized values must not make this door stricter overall:
  // everything at or below both ceilings still has to pass.
  const acceptable = [
    { calories: 20_000 },
    { calories: 20_000, protein: 5_000, carbs: 5_000, fat: 5_000 },
    { calories: 2_400, protein: 18.5, carbs: 60, fat: 9 },
  ];

  for (const extra of acceptable) {
    const { nextCalled, req } = run(registerSchema, { ...account, ...extra });
    assert.equal(nextCalled, true, `expected ${JSON.stringify(extra)} to be accepted`);
    assert.equal(req.body.protein, extra.protein ?? 0);
    assert.equal(req.body.carbs, extra.carbs ?? 0);
    assert.equal(req.body.fat, extra.fat ?? 0);
  }

  // Decimals stay legal — only the calories column is an integer.
  assert.equal(run(registerSchema, { ...account, calories: 2_400, protein: 18.5 }).req.body.protein, 18.5);

  // Goals remain optional entirely, and the macros keep their default of 0.
  const noGoals = run(registerSchema, { ...account });
  assert.equal(noGoals.nextCalled, true);
  assert.equal(noGoals.req.body.calories, undefined);
  assert.equal(noGoals.req.body.protein, 0);

  // The existing wording must not drift when the ceilings are added.
  assert.equal(
    run(registerSchema, { ...account, protein: -1 }).body.errors[0].message,
    "Protein must be zero or positive"
  );
  assert.equal(
    run(registerSchema, { ...account, calories: -1 }).body.errors[0].message,
    "Calories must be positive"
  );
});

test("deleteAccountSchema requires exactly one credential", () => {
  assert.equal(run(deleteAccountSchema, { currentPassword: "secret123" }).nextCalled, true);
  assert.equal(run(deleteAccountSchema, { confirmEmail: "ada@example.com" }).nextCalled, true);
  assert.equal(run(deleteAccountSchema, {}).nextCalled, false);
  assert.equal(
    run(deleteAccountSchema, { currentPassword: "secret123", confirmEmail: "ada@example.com" }).nextCalled,
    false
  );
  assert.equal(run(deleteAccountSchema, { currentPassword: "" }).nextCalled, false);
});

test("new passwords respect bcrypt's UTF-8 byte limit without restricting login", async () => {
  const { loginSchema, changePasswordSchema, passwordResetConfirmSchema } = await import("../src/schemas/authSchemas.js");
  for (const password of ["a".repeat(73), "é".repeat(37)]) {
    assert.equal(run(registerSchema, { ...account, password }).nextCalled, false);
    assert.equal(run(changePasswordSchema, { currentPassword: "old", newPassword: password }).nextCalled, false);
    assert.equal(run(passwordResetConfirmSchema, { email: account.email, code: "123456", newPassword: password }).nextCalled, false);
    assert.equal(run(loginSchema, { email: account.email, password }).nextCalled, true);
  }
  assert.equal(run(registerSchema, { ...account, password: "é".repeat(36) }).nextCalled, true);
});

test("names are trimmed before length validation and persistence", async () => {
  const { updateNameSchema } = await import("../src/schemas/authSchemas.js");
  assert.equal(run(registerSchema, { ...account, name: " a " }).nextCalled, false);
  assert.equal(run(updateNameSchema, { newName: " a " }).nextCalled, false);
  assert.equal(run(registerSchema, { ...account, name: " Ada " }).req.body.name, "Ada");
});
