import assert from "node:assert/strict";
import test from "node:test";

import { actionFailure, GOAL_VIEW_PATHS, MEAL_VIEW_PATHS, RECIPE_VIEW_PATHS } from "../lib/server/actionCore.ts";

// These tests import the real helper rather than a mock, so a regression in the
// path lists or the error mapping fails here directly.

test("each action family revalidates exactly the pages its writes affect", () => {
  assert.deepEqual([...MEAL_VIEW_PATHS], ["/dashboard", "/meals", "/meals/history"]);
  assert.deepEqual([...GOAL_VIEW_PATHS], ["/dashboard", "/meals", "/account"]);
  assert.deepEqual([...RECIPE_VIEW_PATHS], ["/dashboard", "/meals", "/meals/history", "/recipes"]);
});

test("every path is an absolute app route with no trailing slash or query", () => {
  for (const paths of [MEAL_VIEW_PATHS, GOAL_VIEW_PATHS, RECIPE_VIEW_PATHS]) {
    for (const path of paths) {
      assert.match(path, /^\/[a-z/]*$/, `${path} is not a plain app route`);
      assert.ok(!path.endsWith("/"), `${path} has a trailing slash`);
      assert.ok(!path.includes("?"), `${path} carries a query`);
    }
  }
});

test("recipe writes cover the recipe library, which meal and goal writes do not", () => {
  const meals: readonly string[] = MEAL_VIEW_PATHS;
  const goals: readonly string[] = GOAL_VIEW_PATHS;
  const recipes: readonly string[] = RECIPE_VIEW_PATHS;
  assert.ok(recipes.includes("/recipes"));
  assert.ok(!meals.includes("/recipes"));
  assert.ok(!goals.includes("/recipes"));
});

test("goal writes refresh the account page, which meal writes do not", () => {
  const meals: readonly string[] = MEAL_VIEW_PATHS;
  const goals: readonly string[] = GOAL_VIEW_PATHS;
  assert.ok(goals.includes("/account"));
  assert.ok(!meals.includes("/account"));
});

test("an ApiError-shaped failure keeps its code and details", () => {
  const error = Object.assign(new Error("Request rejected"), {
    code: "RECIPE_BLOCKED",
    details: { status: "blocked", difference: 42 },
  });
  assert.deepEqual(actionFailure(error, "fallback"), {
    message: "Request rejected",
    code: "RECIPE_BLOCKED",
    details: { status: "blocked", difference: 42 },
  });
});

test("a coded failure without details still reports its code", () => {
  const error = Object.assign(new Error("Nope"), { code: "RECIPE_LIMIT" });
  const result = actionFailure(error, "fallback");
  assert.equal(result.code, "RECIPE_LIMIT");
  assert.equal(result.message, "Nope");
  assert.equal(result.details, undefined);
});

test("a plain transport error yields only the message, never a code", () => {
  const result = actionFailure(new Error("offline"), "Unable to save");
  assert.deepEqual(result, { message: "offline" });
  assert.equal("code" in result, false);
});

test("a non-Error value falls back to the caller's message", () => {
  for (const thrown of [undefined, null, "boom", 42, {}, []]) {
    const result = actionFailure(thrown, "Unable to complete request");
    assert.deepEqual(result, { message: "Unable to complete request" }, `thrown=${String(thrown)}`);
  }
});

test("an empty or non-string code is treated as no code at all", () => {
  for (const code of ["", 0, null, undefined, {}, []]) {
    const error = Object.assign(new Error("Bad"), { code });
    const result = actionFailure(error, "fallback");
    assert.equal("code" in result, false, `code=${JSON.stringify(code)}`);
    assert.deepEqual(result, { message: "Bad" });
  }
});

test("a thrown object that is not an Error still surfaces its code", () => {
  // Server Actions can reject with a plain object; the code must survive.
  const result = actionFailure({ code: "MEAL_BLOCKED", details: { status: "blocked" } }, "fallback");
  assert.equal(result.code, "MEAL_BLOCKED");
  assert.deepEqual(result.details, { status: "blocked" });
  assert.equal(result.message, "fallback");
});
