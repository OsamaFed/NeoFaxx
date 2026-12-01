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
const recipe: recipes.Recipe = {
  id: 9, user_id: 2, name: "Lunch", servings: 2,
  ingredients: [{ name: "Rice", quantity: 200, unit: "g", calories: 202, protein: 2, carbs: 40, fat: 4 }],
  calories: 202, protein: 2, carbs: 40, fat: 4, created_at: "", updated_at: "",
};

// Execute the real form handlers with isolated hook state, like the builder
// test; this does not simulate a browser or native form validation.
function logSheet(targetDate = "2026-11-01") {
  const states: unknown[] = [];
  let cursor = 0;
  const pending: Promise<unknown>[] = [];
  const calls: { id: number; args: unknown }[] = [];
  const mocks: Record<string, unknown> = {
    react: { ...React,
      useState: (initial: unknown) => {
        const slot = cursor++;
        if (!(slot in states)) states[slot] = typeof initial === "function" ? initial() : initial;
        return [states[slot], (next: unknown) => { states[slot] = typeof next === "function" ? next(states[slot]) : next; }];
      },
      useId: () => "sheet",
      useTransition: () => [false, (work: () => Promise<unknown>) => { pending.push(work()); }],
    },
    "next/navigation": { useRouter: () => ({ refresh: () => {} }) },
    "@/actions/recipes": { logRecipe: async (id: number, args: unknown) => {
      calls.push({ id, args: JSON.parse(JSON.stringify(args)) });
      return { success: true, data: recipe };
    } },
    "@/components/providers/LocaleProvider": { useLocale: () => ({ t: (key: string) => key, locale: "en" }) },
    "@/components/providers/SelectedDateProvider": { useSelectedDate: () => ({ setSelectedDate: () => {}, today: "2026-11-12" }) },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/sheet": { Sheet: "sheet", SheetContent: "section", SheetDescription: "p", SheetFooter: "footer", SheetHeader: "header", SheetTitle: "h2" },
    "@/components/ui/toast": { toast: { success: () => {} } },
    "@/lib/nutrition/recipes": recipes,
    "@/lib/utils": { isDateString },
    "@/lib/nutrition/mealConsistency": consistency,
    "@/lib/i18n/dictionary": { localizeDigits },
  };
  const { outputText } = ts.transpileModule(readFileSync(new URL("../components/recipes/RecipeLogSheet.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {} as { RecipeLogSheet: (props: Record<string, unknown>) => Node };
  runInNewContext(outputText, { exports, require: (id: string) => mocks[id] ?? require(id) });
  let tree: Node;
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
  function render() {
    cursor = 0;
    tree = exports.RecipeLogSheet({ recipe, targetDate, today: "2026-11-12", open: true, onOpenChange: () => {} });
  }
  function change(value: string) {
    const control = find((node) => node.props.id === "sheet-servings");
    (control.props.onChange as Handler)({ target: { value } } as never);
    render();
  }
  async function submit() {
    (find((node) => node.type === "form").props.onSubmit as Handler)({ preventDefault() {} } as never);
    await Promise.all(pending.splice(0));
    render();
  }
  render();
  return { calls, find, change, submit, nodes: () => nodes(tree) };
}

test("log sheet has no date picker and logs the selected day with the entered portion", async () => {
  const ui = logSheet("2026-11-01");
  assert.ok(!ui.nodes().some((node) => node.props.type === "date" || node.props.id === "sheet-date"));
  assert.ok(ui.nodes().some((node) => String(node.props.children).includes("recipeFractionHint")));
  ui.change("1.5");
  await ui.submit();
  assert.deepEqual(ui.calls, [{ id: 9, args: { date: "2026-11-01", servingsLogged: 1.5 } }]);
});

test("log sheet preview resizes with portions and blocks invalid or future selected days", async () => {
  const ui = logSheet("2026-11-01");
  ui.change("1.5");
  const preview = ui.find((node) => node.props["aria-labelledby"] === "sheet-preview");
  assert.ok(preview);
  assert.equal(ui.nodes().filter((node) => node.type === "input" && node.props.id === "sheet-servings").length, 1);
  for (const targetDate of ["", "2026-02-30", "2026-11-13"]) {
    const blocked = logSheet(targetDate);
    blocked.change("1");
    assert.equal(blocked.find((node) => node.type === "button" && node.props.type === "submit").props.disabled, true);
    await blocked.submit();
    assert.equal(blocked.calls.length, 0, `target day ${targetDate}`);
  }
});
