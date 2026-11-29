import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as React from "react";
import ts from "typescript";
import * as recipes from "../lib/nutrition/recipes.ts";
import * as limits from "../lib/limits.ts";

const require = createRequire(import.meta.url);
type Node = { type: unknown; props: Record<string, unknown> };
type Handler = (...args: unknown[]) => unknown;
type Component = (props: Record<string, unknown>) => Node;

// Exercise the real scanner callbacks and ingredient form handlers, with an
// isolated hook state per component. Camera hardware and providers stay mocked.
function editor(ingredient?: recipes.RecipeIngredient) {
  const slots = new Map<unknown, unknown[]>();
  let current: unknown;
  let cursor = 0;
  const saved: recipes.RecipeIngredient[] = [];
  const mocks: Record<string, unknown> = {
    react: { ...React, useState: (initial: unknown) => {
      const states = slots.get(current)!;
      const slot = cursor++;
      if (!(slot in states)) states[slot] = typeof initial === "function" ? initial() : initial;
      return [states[slot], (next: unknown) => { states[slot] = typeof next === "function" ? next(states[slot]) : next; }];
    } },
    "next/dynamic": { default: () => "scanner" },
    "lucide-react": { Camera: "icon", PenLine: "icon", ScanBarcode: "icon", Zap: "icon" },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/label": { Label: "label" },
    "@/components/ui/NumericInput": { NumericInput: "numeric" },
    "@/components/ui/sheet": { Sheet: "sheet", SheetContent: "section", SheetHeader: "header", SheetTitle: "h2", SheetDescription: "p" },
    "@/components/providers/LocaleProvider": { useLocale: () => ({ t: (key: string) => key }) },
    "@/lib/nutrition/recipes": recipes, "@/lib/limits": limits,
  };
  const { outputText } = ts.transpileModule(readFileSync(new URL("../components/recipes/IngredientEditor.tsx", import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {} as { IngredientEditor: Component };
  runInNewContext(outputText, { exports, require: (name: string) => mocks[name] ?? require(name) });
  function call(component: Component, props: Record<string, unknown>) {
    current = component;
    cursor = 0;
    if (!slots.has(component)) slots.set(component, []);
    return component(props);
  }
  let tree: Node;
  function render() { tree = call(exports.IngredientEditor, { ingredient, onSave: (value: recipes.RecipeIngredient) => saved.push(value), onClose: () => {} }); }
  function nodes(value: unknown): Node[] {
    if (Array.isArray(value)) return value.flatMap(nodes);
    if (!value || typeof value !== "object" || !("props" in value)) return [];
    const node = value as Node;
    if (typeof node.type === "function") return nodes(call(node.type as Component, node.props));
    return [node, ...nodes(node.props.children)];
  }
  function find(predicate: (node: Node) => boolean) {
    const node = nodes(tree).find(predicate);
    assert.ok(node, "Expected ingredient control");
    return node;
  }
  function change(id: string, value: unknown) {
    const node = find((candidate) => candidate.props.id === id);
    (node.props.onChange as Handler)(node.type === "numeric" ? value : { target: { value } });
    render();
  }
  function choose(label: string) {
    const button = find((node) => node.type === "button" && Array.isArray(node.props.children) && node.props.children.includes(label));
    (button.props.onClick as Handler)();
    render();
  }
  function submit() {
    (find((node) => node.type === "form").props.onSubmit as Handler)({ preventDefault() {} });
    render();
  }
  render();
  return { saved, find, change, choose, render, submit, nodes: () => nodes(tree) };
}

test("barcode scanner fills a per100g ingredient, quantity edits rescale, and no meal token is retained", () => {
  const ui = editor();
  ui.choose("barcode");
  (ui.find((node) => node.type === "scanner").props.onFound as Handler)({
    name: "Sauce", calories: 50, protein: 0, carbs: 12.5, fat: 0, scanToken: "meal-only-token",
  });
  ui.render();
  assert.equal(ui.find((node) => node.props.id === "ingredient-quantity").props.value, 100);
  ui.change("ingredient-quantity", 29);
  assert.equal(ui.find((node) => node.props.id === "ingredient-calories").props.value, 15);
  ui.submit();
  assert.equal(ui.saved.length, 1);
  assert.equal(ui.saved[0].quantity, 29);
  assert.equal(ui.saved[0].carbs, 3.63);
  assert.equal(ui.saved[0].basis?.quantity, 100);
  assert.equal("scanToken" in ui.saved[0], false);
  assert.equal("source" in ui.saved[0], false);
});

test("photo nutrition uses the reported grams and scales both directions from a stable label basis", () => {
  const ui = editor();
  ui.choose("photo");
  (ui.find((node) => node.type === "scanner").props.onScanned as Handler)({
    imageStatus: "valid", macros: { calories: 100, protein: 0, carbs: 25, fat: 0, servingSize: 30 }, scanToken: "meal-only-token",
  });
  ui.render();
  assert.equal(ui.find((node) => node.props.id === "ingredient-quantity").props.value, 30);
  assert.equal(ui.find((node) => node.type === "select").props.value, "g");
  ui.change("ingredient-name", "Sauce");
  ui.change("ingredient-quantity", 60);
  assert.equal(ui.find((node) => node.props.id === "ingredient-calories").props.value, 200);
  assert.equal(ui.find((node) => node.props.id === "ingredient-carbs").props.value, 50);
  ui.change("ingredient-quantity", 15);
  ui.submit();
  assert.equal(ui.saved[0].calories, 50);
  assert.equal(ui.saved[0].carbs, 12.5);
  assert.equal(ui.saved[0].unit, "g");
  assert.equal(ui.saved[0].basis?.quantity, 30);
  assert.equal("scanToken" in ui.saved[0], false);
  assert.equal("source" in ui.saved[0], false);
  const reopened = editor(ui.saved[0]);
  reopened.change("ingredient-quantity", 60);
  reopened.submit();
  assert.equal(reopened.saved[0].calories, 200);
  assert.equal(reopened.saved[0].basis?.quantity, 30);
});

test("switching a photo serving to grams establishes a new reference without multiplying by the gram count", () => {
  const ui = editor({ name: "Sauce", quantity: 1, unit: "serving", calories: 100, protein: 0, carbs: 25, fat: 0 });
  assert.ok(!ui.nodes().some((node) => node.props.children === "recipeUnitHint"), "unit help is hidden until the unit changes");
  (ui.find((node) => node.type === "select").props.onChange as Handler)({ target: { value: "g" } });
  ui.render();
  assert.ok(ui.nodes().some((node) => node.props.children === "recipeUnitHint"));
  ui.change("ingredient-quantity", 30);
  assert.equal(ui.find((node) => node.props.id === "ingredient-calories").props.value, 100);
  ui.submit();
  assert.equal(ui.saved[0].basis?.quantity, 30);
  assert.equal(recipes.resizeIngredient(ui.saved[0], 60).calories, 200);
});

test("unclear label photos do not fabricate nutrition, and incomplete barcodes require the missing values", () => {
  const unclear = editor();
  unclear.choose("photo");
  (unclear.find((node) => node.type === "scanner").props.onScanned as Handler)({ imageStatus: "unclear", macros: {} });
  unclear.render();
  assert.equal(unclear.find((node) => node.props.role === "alert").props.children, "recipeScanInvalid");
  assert.equal(unclear.saved.length, 0);

  const incomplete = editor();
  incomplete.choose("barcode");
  (incomplete.find((node) => node.type === "scanner").props.onFound as Handler)({ name: "Sauce", calories: null, protein: 1, carbs: 2, fat: null, needsManualScan: true });
  incomplete.render();
  assert.equal(incomplete.find((node) => node.props.id === "ingredient-name").props.value, "Sauce");
  assert.equal(incomplete.find((node) => node.props.id === "ingredient-protein").props.value, 1);
  incomplete.submit();
  assert.equal(incomplete.saved.length, 0);
  incomplete.change("ingredient-calories", 30);
  incomplete.change("ingredient-fat", 2);
  incomplete.submit();
  assert.equal(incomplete.saved.length, 1);
});

test("source picker places manual and quick add before barcode and photo in two columns", () => {
  const ui = editor();
  const labels = ui.nodes().filter((node) => node.type === "button")
    .map((node) => Array.from(node.props.children as unknown[]).filter((child) => typeof child === "string"));
  assert.deepEqual(labels, [["manual"], ["quickAdd"], ["barcode"], ["photo"]]);
  assert.ok(ui.nodes().some((node) => node.type === "div" && String(node.props.className).split(" ").includes("grid-cols-2")));
});

test("quick add requires name and calories, defaults optional macros to zero, and establishes entered nutrition", () => {
  const ui = editor();
  ui.choose("quickAdd");
  assert.ok(ui.nodes().some((node) => node.props.children === "recipeQuickHint"));
  assert.equal(ui.find((node) => node.props.id === "ingredient-quantity").props.value, 1);
  assert.equal(ui.find((node) => node.type === "select").props.value, "serving");
  assert.equal(ui.find((node) => node.props.id === "ingredient-calories").props.value, "");
  for (const macro of ["protein", "carbs", "fat"]) {
    assert.equal(ui.find((node) => node.props.id === `ingredient-${macro}`).props.value, 0);
    assert.ok(!ui.find((node) => node.props.id === `ingredient-${macro}`).props.required);
  }
  ui.submit();
  assert.equal(ui.saved.length, 0);
  ui.change("ingredient-name", "Snack");
  ui.submit();
  assert.equal(ui.saved.length, 0, "calories must be supplied");
  ui.change("ingredient-calories", 120);
  ui.change("ingredient-name", " ");
  ui.submit();
  assert.equal(ui.saved.length, 0, "name must be supplied");
  ui.change("ingredient-name", "Snack");
  ui.change("ingredient-quantity", 2);
  assert.equal(ui.find((node) => node.props.id === "ingredient-calories").props.value, 120);
  ui.submit();
  assert.deepEqual(ui.saved, [{ name: "Snack", quantity: 2, unit: "serving", calories: 120, protein: 0, carbs: 0, fat: 0,
    basis: { quantity: 2, calories: 120, protein: 0, carbs: 0, fat: 0 } }]);
  const reopened = editor(ui.saved[0]);
  reopened.change("ingredient-quantity", 1);
  reopened.submit();
  assert.equal(reopened.saved[0].calories, 60);
});

test("unknown or invalid photo weights never guess grams; typed label mass preserves macros until saved", () => {
  for (const servingSize of [null, undefined, 0, -1, Infinity, NaN, 5000.01]) {
    const ui = editor();
    ui.choose("photo");
    (ui.find((node) => node.type === "scanner").props.onScanned as Handler)({
      imageStatus: "valid", macros: { calories: 100, protein: 0, carbs: 25, fat: 0, servingSize }, scanToken: "signed-meal-token",
    });
    ui.render();
    assert.equal(ui.find((node) => node.props.id === "ingredient-quantity").props.value, "", `weight ${servingSize}`);
    assert.equal(ui.find((node) => node.type === "select").props.value, "g");
    assert.equal(ui.find((node) => node.props.htmlFor === "ingredient-quantity").props.children, "recipeLabelWeight");
    assert.ok(ui.nodes().some((node) => node.props.children === "recipePhotoWeightHint"));
    ui.change("ingredient-name", "Sauce");
    for (const invalid of ["", 0, -1, 5000.01]) {
      ui.change("ingredient-quantity", invalid);
      ui.submit();
      assert.equal(ui.saved.length, 0, `invalid entered weight ${invalid}`);
    }
    for (const amount of [3, 30]) {
      ui.change("ingredient-quantity", amount);
      assert.equal(ui.find((node) => node.props.id === "ingredient-calories").props.value, 100);
      assert.equal(ui.find((node) => node.props.id === "ingredient-carbs").props.value, 25);
    }
    ui.submit();
    assert.equal(ui.saved.length, 1);
    assert.equal(ui.saved[0].basis?.quantity, 30);
    assert.equal("scanToken" in ui.saved[0], false);
    assert.equal("source" in ui.saved[0], false);
    assert.equal(recipes.resizeIngredient(ui.saved[0], 60).calories, 200);
    const reopened = editor(ui.saved[0]);
    reopened.change("ingredient-quantity", 15);
    reopened.submit();
    assert.equal(reopened.saved[0].carbs, 12.5);
    assert.equal(reopened.saved[0].basis?.quantity, 30);
  }
});

test("manual entry describes the typed quantity without scaling nutrition until the ingredient is established", () => {
  const ui = editor();
  ui.choose("manual");
  ui.change("ingredient-name", "Rice");
  ui.change("ingredient-calories", 101);
  ui.change("ingredient-protein", 1);
  ui.change("ingredient-carbs", 20);
  ui.change("ingredient-fat", 2);
  ui.change("ingredient-quantity", 1);
  ui.change("ingredient-quantity", 100);
  assert.equal(ui.find((node) => node.props.id === "ingredient-calories").props.value, 101);
  assert.equal(ui.find((node) => node.props.id === "ingredient-carbs").props.value, 20);
  assert.equal(ui.saved.length, 0, "typing must not save an ingredient");
  ui.submit();
  assert.deepEqual(ui.saved, [{ name: "Rice", quantity: 100, unit: "g", calories: 101, protein: 1, carbs: 20, fat: 2,
    basis: { quantity: 100, calories: 101, protein: 1, carbs: 20, fat: 2 } }]);

  const established = editor(ui.saved[0]);
  established.change("ingredient-quantity", 200);
  assert.equal(established.find((node) => node.props.id === "ingredient-calories").props.value, 202);
  established.submit();
  assert.equal(established.saved[0].carbs, 40);
  assert.equal(established.saved[0].basis?.quantity, 100);
});
