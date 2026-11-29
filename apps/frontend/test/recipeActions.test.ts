import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import { getLocalDateString, isDateString, toErrorMessage } from "../lib/utils.ts";
import { actionFailure as realActionFailure, RECIPE_VIEW_PATHS as realRecipePaths } from "../lib/server/actionCore.ts";
import type { RecipeInput } from "../lib/nutrition/recipes.ts";

type Actions = typeof import("../actions/recipes.ts");
class ApiError extends Error {
  code: string;
  constructor(message: string, code: string) { super(message); this.code = code; }
}
const input: RecipeInput = {
  name: "Lunch", servings: 3,
  ingredients: [{ name: "Rice", quantity: 250, unit: "g", calories: 309, protein: 8.33, carbs: 50.3, fat: 6.28,
    basis: { quantity: 100, calories: 123.4, protein: 3.33, carbs: 20.12, fat: 2.51 } }],
};
const rawRecipe = {
  id: 7, user_id: 2, name: "Lunch", servings: "3", calories: "309", protein: "8.33", carbs: "50.30", fat: "6.28",
  ingredients: [{ name: "Rice", quantity: "250", unit: "g", calories: "309", protein: "8.33", carbs: "50.30", fat: "6.28",
    basis: { quantity: "100", calories: "123.4", protein: "3.33", carbs: "20.12", fat: "2.51" } }],
  created_at: "2026-11-10T12:00:00Z", updated_at: "2026-11-10T12:00:00Z",
};
const rawMeal = { id: 19, name: "Lunch", date: "2026-11-10", calories: "155", protein: "4.17", carbs: "25.15", fat: "3.14" };
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

function harness(options: { response?: unknown; error?: Error; selected?: string; today?: string } = {}) {
  const requests: { path: string; method: string; body?: unknown }[] = [];
  const revalidated: string[] = [];
  const selectedDefaults: string[] = [];
  const mocks: Record<string, unknown> = {
    "next/cache": { revalidatePath: (path: string) => revalidated.push(path) },
    // Only next/cache is stubbed: it cannot be resolved outside Next. The path
    // constants and error extraction are the REAL implementations from
    // lib/server/actionCore.ts, so a broken helper fails these tests.
    "@/lib/server/actionHelpers": {
      RECIPE_VIEW_PATHS: realRecipePaths,
      revalidatePaths: (paths: readonly string[]) => { for (const path of paths) revalidated.push(path); },
      actionFailure: realActionFailure,
    },
    "@/lib/server/api": {
      ApiError,
      fetchApi: async (path: string, init?: { method?: string; body?: string }) => {
        requests.push({ path, method: init?.method ?? "GET", ...(init?.body ? { body: JSON.parse(init.body) } : {}) });
        if (options.error) throw options.error;
        return options.response ?? rawRecipe;
      },
      readApiData: async (response: unknown) => response,
    },
    "@/lib/server/session": {
      getTodayDateString: async () => options.today ?? "2026-11-12",
      getSelectedDate: async (fallback: string) => { selectedDefaults.push(fallback); return options.selected ?? "2026-11-10"; },
    },
    "@/lib/utils": { getLocalDateString, isDateString, toErrorMessage },
  };
  const source = readFileSync(new URL("../actions/recipes.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS } });
  const exports = {};
  runInNewContext(outputText, { exports, require: (id: string) => {
    assert.ok(id in mocks, `Unexpected dependency: ${id}`);
    return mocks[id];
  } });
  return { actions: exports as Actions, requests, revalidated, selectedDefaults };
}

function assertInvalidations(paths: string[], id?: number) {
  assert.deepEqual(paths, ["/dashboard", "/meals", "/meals/history", "/recipes", ...(id ? [`/recipes/${id}/edit`] : [])]);
}

function assertNormalized(recipe: NonNullable<Awaited<ReturnType<Actions["getRecipe"]>>["data"]>) {
  assert.deepEqual(plain(recipe), {
    ...rawRecipe, servings: 3, calories: 309, protein: 8.33, carbs: 50.3, fat: 6.28,
    ingredients: input.ingredients,
  });
}

test("list/detail reads use helper-relative paths and normalize every nested pg numeric", async () => {
  const list = harness({ response: [rawRecipe] });
  const result = await list.actions.getRecipes();
  assert.ok(result.data);
  assertNormalized(result.data[0]);
  assert.deepEqual(list.requests, [{ path: "/recipes", method: "GET" }]);
  const detail = harness();
  const single = await detail.actions.getRecipe(7);
  assert.ok(single.data);
  assertNormalized(single.data);
  assert.deepEqual(detail.requests, [{ path: "/recipes/7", method: "GET" }]);
  assert.deepEqual([...list.revalidated, ...detail.revalidated], []);
});

test("create/update explicitly whitelist recipe, ingredient and basis fields even for direct action callers", async () => {
  const contaminated = {
    ...input, source: "photo", scanToken: "private", validation_status: "normal", calories: 99999,
    ingredients: input.ingredients.map((ingredient) => ({ ...ingredient, source: "barcode", scanToken: "secret", validation_status: "normal",
      basis: { ...ingredient.basis!, source: "photo", scanToken: "nested-secret", validation_status: "normal" } })),
  };
  for (const method of ["POST", "PATCH"] as const) {
    const h = harness();
    const result = method === "POST" ? await h.actions.createRecipe(contaminated) : await h.actions.updateRecipe(7, contaminated);
    assert.equal(result.success, true);
    assert.ok(result.data);
    assertNormalized(result.data);
    assert.deepEqual(h.requests, [{ path: method === "POST" ? "/recipes" : "/recipes/7", method, body: input }]);
    assertInvalidations(h.revalidated, method === "PATCH" ? 7 : undefined);
  }
});

test("partial updates do not invent missing fields and delete uses DELETE", async () => {
  const update = harness();
  await update.actions.updateRecipe(7, { name: "New name" });
  assert.deepEqual(update.requests, [{ path: "/recipes/7", method: "PATCH", body: { name: "New name" } }]);
  const remove = harness({ response: null });
  assert.equal((await remove.actions.deleteRecipe(7)).success, true);
  assert.deepEqual(remove.requests, [{ path: "/recipes/7", method: "DELETE" }]);
  assertInvalidations(remove.revalidated, 7);
});

test("one-off logging makes ONLY the draft log request, strips provenance and normalizes meal nutrition", async () => {
  const h = harness({ response: rawMeal });
  const result = await h.actions.logRecipeDraft({ ...input, servingsLogged: 1.5,
    ...{ source: "photo", scanToken: "secret", validation_status: "normal" },
    ingredients: input.ingredients.map((ingredient) => ({ ...ingredient, scanToken: "nested", source: "barcode" })),
  });
  assert.equal(result.success, true);
  assert.deepEqual(h.requests, [{ path: "/recipes/log", method: "POST", body: { ...input, date: "2026-11-10", servingsLogged: 1.5 } }]);
  assert.deepEqual(h.selectedDefaults, ["2026-11-12"]);
  assert.deepEqual(plain(result.data), { ...rawMeal, calories: 155, protein: 4.17, carbs: 25.15, fat: 3.14 });
  assertInvalidations(h.revalidated);
});

test("saved recipe logging sends portions and explicit selected date, not a recipe create", async () => {
  const h = harness({ response: rawMeal });
  assert.equal((await h.actions.logRecipe(7, { date: "2024-02-29", servingsLogged: 0.01 })).success, true);
  assert.deepEqual(h.requests, [{ path: "/recipes/7/log", method: "POST", body: { date: "2024-02-29", servingsLogged: 0.01 } }]);
  assert.deepEqual(h.selectedDefaults, []);
  assertInvalidations(h.revalidated);
});

test("both log actions reject impossible, malformed, future and invalid cookie dates before API access", async () => {
  for (const date of ["2026-02-30", "2025-02-29", "2026-13-01", "2026-1-01", "2026-11-13", "2026-11-12T00:00:00Z", ""]) {
    for (const draft of [false, true]) {
      const h = harness();
      const result = draft ? await h.actions.logRecipeDraft({ ...input, date, servingsLogged: 1 }) : await h.actions.logRecipe(7, { date, servingsLogged: 1 });
      assert.equal(result.code, "RECIPE_INVALID", date);
      assert.deepEqual(h.requests, []);
      assert.deepEqual(h.revalidated, []);
    }
    const cookie = harness({ selected: date });
    assert.equal((await cookie.actions.logRecipe(7, { servingsLogged: 1 })).code, "RECIPE_INVALID");
    assert.deepEqual(cookie.requests, []);
  }
});

test("every API failure preserves its machine error and never revalidates successful pages", async () => {
  for (const code of ["RECIPE_INVALID", "RECIPE_BOUNDS", "RECIPE_BLOCKED", "RECIPE_NOT_FOUND", "RECIPE_LIMIT"]) {
    const operations: ((actions: Actions) => Promise<unknown>)[] = [
      (a) => a.getRecipes(), (a) => a.getRecipe(7), (a) => a.createRecipe(input),
      (a) => a.updateRecipe(7, input), (a) => a.deleteRecipe(7),
      (a) => a.logRecipe(7, { servingsLogged: 1 }), (a) => a.logRecipeDraft({ ...input, servingsLogged: 1 }),
    ];
    for (const operation of operations) {
      const h = harness({ error: new ApiError("Request rejected", code) });
      assert.deepEqual(plain(await operation(h.actions)), { message: "Request rejected", code });
      assert.deepEqual(h.revalidated, []);
    }
  }
});

test("transport failures return an action error without pretending a write succeeded", async () => {
  const h = harness({ error: new Error("offline") });
  const result = await h.actions.createRecipe(input);
  assert.equal(result.success, undefined);
  assert.equal(result.code, undefined);
  assert.equal(result.message, "offline");
  assert.deepEqual(h.revalidated, []);
});
