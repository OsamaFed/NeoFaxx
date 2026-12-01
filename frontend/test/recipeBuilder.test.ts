import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as React from "react";
import ts from "typescript";
import * as recipes from "../lib/nutrition/recipes.ts";
import * as consistency from "../lib/nutrition/mealConsistency.ts";
import { isDateString } from "../lib/utils.ts";
import { localizeDigits } from "../lib/i18n/dictionary/index.ts";

const require = createRequire(import.meta.url);
type Node = { type: unknown; props: Record<string, unknown> };
type Handler = (...args: never[]) => unknown;
const ingredient: recipes.RecipeIngredient = {
  name: "Rice", quantity: 100, unit: "g", calories: 101, protein: 1, carbs: 20, fat: 2,
};
const saved: recipes.Recipe = {
  id: 7, user_id: 2, name: "Lunch", servings: 3, ingredients: [ingredient],
  calories: 101, protein: 1, carbs: 20, fat: 2, created_at: "", updated_at: "",
};

// Like loginLoading.test.ts, execute real event handlers using a small hook
// harness; this is not a browser or a replacement for React scheduling tests.
function builder(recipe?: recipes.Recipe, targetDate = "2026-11-10") {
  const states: unknown[] = [];
  let cursor = 0;
  const pending: Promise<unknown>[] = [];
  const calls: { method: string; args: unknown[] }[] = [];
  const navigations: string[] = [];
  const action = (method: string) => async (...args: unknown[]) => {
    calls.push({ method, args: JSON.parse(JSON.stringify(args)) });
    return { success: true, data: saved };
  };
  const mocks: Record<string, unknown> = {
    react: { ...React,
      useState: (initial: unknown) => {
        const slot = cursor++;
        if (!(slot in states)) states[slot] = typeof initial === "function" ? initial() : initial;
        return [states[slot], (next: unknown) => { states[slot] = typeof next === "function" ? next(states[slot]) : next; }];
      },
      useEffect: () => {},
      useTransition: () => [false, (work: () => Promise<unknown>) => { pending.push(work()); }],
    },
    "next/link": { default: "a" },
    "next/navigation": { useRouter: () => ({ push: (path: string) => navigations.push(path), refresh: () => {} }) },
    "lucide-react": { ChevronDown: "span", Pencil: "span", Plus: "span", Trash2: "span" },
    "@/actions/recipes": { createRecipe: action("create"), updateRecipe: action("update"), logRecipeDraft: action("logDraft") },
    "@/components/providers/LocaleProvider": { useLocale: () => ({ t: (key: string) => key, locale: "en" }) },
    "@/components/providers/SelectedDateProvider": { useSelectedDate: () => ({ setSelectedDate: () => {} }) },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/label": { Label: "label" },
    "@/components/ui/NumericInput": { NumericInput: "numeric" },
    "@/components/ui/toast": { toast: { success: () => {} } },
    "@/components/recipes/IngredientEditor": { IngredientEditor: "ingredient-editor" },
    "@/components/recipes/RecipeNutrition": { RecipeNutrition: "nutrition" },
    "@/lib/nutrition/recipes": recipes,
    "@/lib/nutrition/mealConsistency": consistency,
    "@/lib/utils": { isDateString },
    "@/lib/i18n/dictionary": { localizeDigits },
  };
  const { outputText } = ts.transpileModule(readFileSync(new URL("../components/recipes/RecipeBuilder.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {} as { RecipeBuilder: (props: unknown) => Node };
  runInNewContext(outputText, { exports, crypto: { randomUUID: () => "ingredient-1" }, require: (id: string) => mocks[id] ?? require(id) });
  let tree: Node;
  function render() { cursor = 0; tree = exports.RecipeBuilder({ recipe, targetDate, today: "2026-11-12" }); }
  function nodes(value: unknown): Node[] {
    if (Array.isArray(value)) return value.flatMap(nodes);
    if (!value || typeof value !== "object" || !("props" in value)) return [];
    const node = value as Node;
    return [node, ...nodes(node.props.children)];
  }
  function find(predicate: (node: Node) => boolean) {
    const node = nodes(tree).find(predicate);
    assert.ok(node, "Expected rendered control");
    return node;
  }
  function change(id: string, value: unknown) {
    const control = find((node) => node.props.id === id);
    (control.props.onChange as Handler)(...(control.type === "numeric" ? [value] : [{ target: { value } }]) as never[]);
    render();
  }
  async function submit(value: "save" | "log") {
    (find((node) => node.type === "form").props.onSubmit as Handler)({ preventDefault() {}, nativeEvent: { submitter: { value } } } as never);
    await Promise.all(pending.splice(0));
    render();
  }
  render();
  return { calls, navigations, find, change, submit, render, nodes: (root: unknown = tree) => nodes(root) };
}

test("new builder can log a one-off without saving, then explicit save creates once and subsequent save updates", async () => {
  const ui = builder();
  ui.change("recipe-name", "Lunch");
  (ui.find((n) => n.type === "button" && Array.isArray(n.props.children) && n.props.children.includes("recipeAddIngredient")).props.onClick as Handler)();
  ui.render();
  (ui.find((n) => n.type === "ingredient-editor").props.onSave as Handler)(ingredient as never);
  ui.render();
  assert.equal(ui.calls.length, 0, "adding an ingredient must not save a meal");
  await ui.submit("log");
  assert.deepEqual([...ui.calls], [{ method: "logDraft", args: [{ name: "Lunch", servings: 1, ingredients: [ingredient], date: "2026-11-10", servingsLogged: 1 }] }]);
  assert.deepEqual(ui.navigations, ["/meals?date=2026-11-10"]);
  await ui.submit("save");
  assert.deepEqual(ui.navigations, ["/meals?date=2026-11-10", "/recipes?date=2026-11-10"],
    "an explicit save returns to the saved-meals library");
  await ui.submit("save");
  assert.deepEqual(ui.calls.map((call) => call.method), ["logDraft", "create", "update"]);
  assert.equal(ui.calls[2].args[0], 7);
  assert.deepEqual(ui.navigations, ["/meals?date=2026-11-10", "/recipes?date=2026-11-10", "/recipes?date=2026-11-10"],
    "updating a saved meal also returns to the library");
});

test("saved builder logs current edited draft, without silently updating the library", async () => {
  const ui = builder(saved);
  ui.change("recipe-portions", 1.5);
  await ui.submit("log");
  assert.deepEqual(ui.calls, [{ method: "logDraft", args: [{ name: "Lunch", servings: 3, ingredients: [ingredient], date: "2026-11-10", servingsLogged: 1.5 }] }]);
});

test("yield integer 1..100 and log portion .01..100 bounds are enforced by submission handlers", async () => {
  for (const value of [0, 0.5, 100.01, 101, ""]) {
    const ui = builder(saved);
    ui.change("recipe-yield", value);
    await ui.submit("save");
    await ui.submit("log");
    assert.equal(ui.calls.length, 0, `yield ${value}`);
  }
  for (const value of [0, 0.009, -1, 100.01, ""]) {
    const ui = builder(saved);
    ui.change("recipe-portions", value);
    await ui.submit("log");
    assert.equal(ui.calls.length, 0, `portions ${value}`);
    await ui.submit("save");
    assert.equal(ui.calls[0].method, "update", "an invalid logged portion must not prohibit saving the recipe");
  }
  for (const value of [1, 100]) {
    const ui = builder({ ...saved, calories: 0, protein: 0, carbs: 0, fat: 0,
      ingredients: [{ ...ingredient, calories: 0, protein: 0, carbs: 0, fat: 0 }] });
    ui.change("recipe-yield", value);
    ui.change("recipe-portions", value === 1 ? 0.01 : 100);
    await ui.submit("log");
    assert.equal(ui.calls[0]?.method, "logDraft");
  }
});

test("invalid and future dates block logging but never block explicit library save", async () => {
  for (const value of ["2026-02-30", "2026-11-13", ""]) {
    const ui = builder(saved, value);
    await ui.submit("log");
    assert.equal(ui.calls.length, 0);
    await ui.submit("save");
    assert.equal(ui.calls[0].method, "update");
  }
});

test("one aggregate preview shows the amount being logged, with no duplicate ingredient or per-serving panels", () => {
  for (const recipe of [undefined, saved, { ...saved, ingredients: [ingredient, { ...ingredient, name: "Extra rice" }] }]) {
    const ui = builder(recipe);
    const previews = ui.nodes().filter((node) => node.type === "nutrition");
    assert.equal(previews.length, 1, "the main page must contain exactly one nutrition aggregate");
    const expected = !recipe ? { calories: 0, protein: 0, carbs: 0, fat: 0 }
      : recipe.ingredients.length === 1 ? { calories: 34, protein: 0.33, carbs: 6.67, fat: 0.67 }
        : { calories: 67, protein: 0.67, carbs: 13.33, fat: 1.33 };
    assert.deepEqual(previews[0].props.values, expected);
    if (recipe) {
      ui.change("recipe-portions", 1.5);
      assert.deepEqual(ui.find((node) => node.type === "nutrition").props.values,
        recipe.ingredients.length === 1 ? { calories: 51, protein: 0.5, carbs: 10, fat: 1 }
          : { calories: 101, protein: 1, carbs: 20, fat: 2 });
    }
  }
});

test("only serving controls stay mounted inside initially closed native options; logging retains the selected day", async () => {
  for (const recipe of [undefined, saved]) {
    const ui = builder(recipe);
    const details = ui.find((node) => node.type === "details" && node.props.id === "recipe-options");
    assert.ok(details.props.open === undefined || details.props.open === false, "options start closed");
    const descendants = ui.nodes(details.props.children);
    const summary = descendants.find((node) => node.type === "summary");
    assert.ok(summary, "native options have a summary");
    assert.ok(summary.props.children === "recipeOptions" || ui.nodes(summary.props.children).some((node) => node.props.children === "recipeOptions"));
    assert.ok(!ui.nodes().some((node) => node.props.type === "date" || node.props.id === "recipe-date"));
    assert.ok(!ui.nodes().some((node) => node.props.children === "2026-11-10"), "selected date has no visible summary");
    for (const id of ["recipe-portions", ...(recipe ? ["recipe-yield"] : [])]) {
      assert.ok(descendants.some((node) => node.props.id === id), `${id} belongs inside options`);
    }
    const checkbox = descendants.find((node) => node.props.type === "checkbox");
    assert.ok(checkbox, "split-servings toggle belongs inside options");
    assert.equal(checkbox.props.checked, Boolean(recipe));
    assert.equal(ui.find((node) => node.props.id === "recipe-name").props.required, true);
    if (!recipe) {
      assert.ok(!descendants.some((node) => node.props.id === "recipe-yield"));
      (checkbox.props.onChange as Handler)({ target: { checked: true } } as never);
      ui.render();
      ui.change("recipe-yield", 4);
      assert.ok(ui.nodes(ui.find((node) => node.props.id === "recipe-options")).some((node) => node.props.id === "recipe-yield"));
    } else {
      assert.equal(ui.find((node) => node.props.id === "recipe-yield").props.value, 3);
      ui.change("recipe-portions", 1.5);
      // Native disclosure toggles do not unmount children. Exercise any supplied
      // toggle handler as well; this harness does not simulate browser layout.
      for (const open of [true, false]) {
        const options = ui.find((node) => node.props.id === "recipe-options");
        (options.props.onToggle as Handler | undefined)?.({ currentTarget: { open }, target: { open } } as never);
        ui.render();
      }
      await ui.submit("log");
      assert.deepEqual(ui.calls, [{ method: "logDraft", args: [{ name: "Lunch", servings: 3, ingredients: [ingredient], date: "2026-11-10", servingsLogged: 1.5 }] }]);
    }
  }
});

test("inline row quantity updates the live aggregate and logs the resized draft without saving", async () => {
  const ui = builder(saved);
  ui.change("quantity-0", 200);
  ui.change("recipe-portions", 1.5);
  assert.equal(ui.calls.length, 0);
  assert.deepEqual(ui.find((node) => node.type === "nutrition").props.values, { calories: 101, protein: 1, carbs: 20, fat: 2 });
  await ui.submit("log");
  assert.deepEqual(ui.calls, [{ method: "logDraft", args: [{
    name: "Lunch", servings: 3, date: "2026-11-10", servingsLogged: 1.5,
    ingredients: [{ ...ingredient, quantity: 200, calories: 202, protein: 2, carbs: 40, fat: 4,
      basis: { quantity: 100, calories: 101, protein: 1, carbs: 20, fat: 2 } }],
  }] }]);
});

test("cleared or out-of-range inline quantities block both save and logging", async () => {
  for (const value of ["", 0, -1, 5000.01]) {
    const ui = builder(saved);
    ui.change("quantity-0", value);
    await ui.submit("log");
    await ui.submit("save");
    assert.equal(ui.calls.length, 0, `invalid row quantity ${value} must not submit stale nutrition`);
    ui.change("quantity-0", 100);
    await ui.submit("log");
    assert.equal(ui.calls[0]?.method, "logDraft", "correcting the amount restores submission");
  }
});

test("summary retains native log/save submit intents and a quieter validation-independent save", () => {
  const ui = builder(saved);
  const submits = ui.nodes().filter((node) => node.type === "button" && node.props.type === "submit");
  assert.equal(submits.length, 2);
  const log = submits.find((node) => node.props.value === "log");
  const save = submits.find((node) => node.props.value === "save");
  assert.ok(log);
  assert.ok(save);
  assert.equal(log.props.form, "recipe-builder");
  assert.equal(save.props.form, "recipe-builder");
  assert.equal(save.props.variant, "ghost");
  assert.equal(save.props.formNoValidate, true);
  ui.change("recipe-portions", 0);
  assert.equal(ui.find((node) => node.props.value === "log").props.disabled, true);
  assert.equal(ui.find((node) => node.props.value === "save").props.disabled, false);
});

test("out-of-range nutrition blocks both save and log with a visible bounds error", async () => {
  const ui = builder({ ...saved, servings: 1, calories: 20_001, ingredients: [{ ...ingredient, calories: 20_001 }] });
  const alerts = ui.nodes().filter((node) => node.props.role === "alert").map((node) => node.props.children);
  assert.ok(alerts.includes("recipeBounds"));
  assert.equal(ui.find((node) => node.props.value === "log").props.disabled, true);
  assert.equal(ui.find((node) => node.props.value === "save").props.disabled, true);
  await ui.submit("log");
  await ui.submit("save");
  assert.equal(ui.calls.length, 0);
});

test("blocked macro consistency stops both actions while a warning still allows logging", async () => {
  const blocked = builder({ ...saved, servings: 1, calories: 1000, ingredients: [{ ...ingredient, calories: 1000, fat: 139 }] });
  assert.ok(blocked.nodes().some((node) => node.props.role === "alert" && node.props.children === "recipeBlocked"));
  assert.equal(blocked.find((node) => node.props.value === "log").props.disabled, true);
  assert.equal(blocked.find((node) => node.props.value === "save").props.disabled, true);
  await blocked.submit("log");
  assert.equal(blocked.calls.length, 0);

  const warning = builder({ ...saved, servings: 1, calories: 1000, ingredients: [{ ...ingredient, calories: 1000, fat: 128 }] });
  assert.ok(warning.nodes().some((node) => node.props.children === "recipeWarning"));
  assert.equal(warning.find((node) => node.props.value === "log").props.disabled, false);
  await warning.submit("log");
  assert.equal(warning.calls[0]?.method, "logDraft");
});

test("a portion that pushes logged nutrition over the bounds blocks only logging", async () => {
  const full = { ...ingredient, calories: 20_000, protein: 5_000, carbs: 0, fat: 0 };
  const ui = builder({ ...saved, servings: 1, calories: 20_000, protein: 5_000, carbs: 0, fat: 0, ingredients: [full] });
  ui.change("recipe-portions", 2);
  assert.ok(ui.nodes().some((node) => node.props.role === "alert" && node.props.children === "recipeBounds"));
  assert.equal(ui.find((node) => node.props.value === "log").props.disabled, true);
  assert.equal(ui.find((node) => node.props.value === "save").props.disabled, false);
  await ui.submit("log");
  assert.equal(ui.calls.length, 0);
  await ui.submit("save");
  assert.equal(ui.calls[0].method, "update");
});

test("invalid collapsed options explain why logging is disabled without blocking a valid recipe save", () => {
  for (const [id, value] of [["recipe-portions", 0], ["recipe-yield", 0]] as const) {
    const ui = builder(saved);
    ui.change(id, value);
    const footer = ui.find((node) => node.type === "section" && node.props["aria-labelledby"] === "recipe-log-heading");
    assert.ok(ui.nodes(footer).some((node) => node.props.role === "alert" && node.props.children === "recipeOptionsInvalid"));
    assert.equal(ui.find((node) => node.props.value === "log").props.disabled, true);
    if (id !== "recipe-yield") assert.equal(ui.find((node) => node.props.value === "save").props.disabled, false);
  }
});
