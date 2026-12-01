import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import * as serving from "../lib/nutrition/mealServing.ts";
import * as limits from "../lib/limits.ts";
import * as micronutrients from "../lib/nutrition/micronutrients.ts";
import * as recipes from "../lib/nutrition/recipes.ts";
import * as mealConsistency from "../lib/nutrition/mealConsistency.ts";
import { actionFailure as realActionFailure, MEAL_VIEW_PATHS as realMealPaths } from "../lib/server/actionCore.ts";

const require = createRequire(import.meta.url);

function load<T>(path: string, mocks: Record<string, unknown>): T {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  runInNewContext(outputText, { exports, FormData, require: (id: string) => mocks[id] ?? require(id) });
  return exports as T;
}

type MealFormModule = typeof import("../components/meals/MealForm.tsx");

function renderForm(props: Partial<React.ComponentProps<MealFormModule["MealForm"]>> = {}) {
  const { MealForm } = load<MealFormModule>("components/meals/MealForm.tsx", {
    "@/lib/nutrition/mealServing": serving,
    "@/lib/limits": limits,
    "@/lib/nutrition/micronutrients": micronutrients,
    "@/lib/nutrition/recipes": recipes,
    "@/lib/nutrition/mealConsistency": mealConsistency,
    "@/lib/hooks/useMealConsistencyGate": { useMealConsistencyGate: () => ({ pending: null }) },
    "@/components/meals/MealMismatchDialog": { MealMismatchDialog: () => null },
    "@/components/providers/LocaleProvider": { useLocale: () => ({ t: (key: string) => key }) },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/label": { Label: "label" },
    "@/components/ui/NumericInput": {
      NumericInput: ({ id, name, value, required, max, onChange }: React.InputHTMLAttributes<HTMLInputElement>) =>
        React.createElement("input", { id, name, value, required, max, onChange }),
    },
  });
  return renderToStaticMarkup(React.createElement(MealForm, {
    mode: "edit", targetDate: "2026-11-11", initialName: "Bread",
    initialMacros: { calories: 260, protein: 9, carbs: 47, fat: 4 },
    onSubmit: () => {}, onCancel: () => {}, ...props,
  }));
}

test("edit renders the saved serving size with a submitted unit and a save button", () => {
  const html = renderForm({ initialServingSize: 200, initialServingUnit: "g" });
  assert.match(html, /<input[^>]*name="serving_size"[^>]*value="200"/);
  assert.match(html, /<input[^>]*type="hidden"[^>]*name="serving_unit"[^>]*value="g"/);
  assert.match(html, /<button[^>]*type="submit"[^>]*>save<\/button>/);
  assert.doesNotMatch(html, /relativeServingHint/);
});

test("an old meal shows one relative serving, never an invented 100g", () => {
  const html = renderForm();
  assert.match(html, /<input[^>]*name="serving_size"[^>]*value="1"/);
  assert.match(html, /<input[^>]*name="serving_unit"[^>]*value="serving"/);
  assert.match(html, /relativeServingHint/);
});

test("scan creation submits the selected serving metadata too", () => {
  const html = renderForm({ mode: "scan", initialServingSize: 100 });
  assert.match(html, /<input[^>]*name="serving_size"[^>]*value="100"/);
  assert.match(html, /<select[^>]*name="serving_unit"/);
});

test("server actions send the frontend totals and serving metadata in POST and PATCH", async () => {
  const requests: { path: string; method: string; body: Record<string, unknown> }[] = [];
  const actions = load<typeof import("../actions/meals.ts")>("actions/meals.ts", {
    "next/cache": { revalidatePath: () => {} },
    // Only next/cache is stubbed: it cannot be resolved outside Next. The path
    // constants and error extraction are the REAL implementations from
    // lib/server/actionCore.ts, so a broken helper fails these tests.
    "@/lib/server/actionHelpers": {
      MEAL_VIEW_PATHS: realMealPaths,
      revalidatePaths: () => {},
      actionFailure: realActionFailure,
    },
    "@/lib/server/api": {
      fetchApi: async (path: string, options: { method: string; body: string }) => {
        requests.push({ path, method: options.method, body: JSON.parse(options.body) });
        return {};
      },
      readApiData: async () => ({}),
    },
    "@/lib/utils": {},
    "@/lib/nutrition/micronutrients": micronutrients,
  });
  const form = new FormData();
  for (const [key, value] of Object.entries({
    name: "Bread", calories: 520, protein: 18, carbs: 94, fat: 8,
    serving_size: 200, serving_unit: "g", micro_fiber: 4,
  })) form.set(key, String(value));
  assert.equal((await actions.addMeal({}, form)).success, true);
  assert.equal((await actions.updateMeal(42, form)).success, true);
  assert.deepEqual(requests.map(({ path, method }) => [path, method]), [["/meals", "POST"], ["/meals/42", "PATCH"]]);
  for (const { body } of requests) {
    assert.deepEqual(body, {
      name: "Bread", calories: 520, protein: 18, carbs: 94, fat: 8,
      serving_size: 200, serving_unit: "g", micronutrients: { fiber: 4 },
    });
  }
});
