import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as React from "react";
import ts from "typescript";
import * as recipes from "../lib/nutrition/recipes.ts";
import * as consistency from "../lib/nutrition/mealConsistency.ts";
import * as utils from "../lib/utils.ts";
import * as dictionary from "../lib/i18n/dictionary/index.ts";
import * as refresh from "../lib/server/authRefresh.ts";

// The proxy reads its cookie names and API base from lib/server/sessionConstants. The
// real module resolves process.env.API_URL in this outer context, where the
// test does not set it, so the mock supplies the same values the vm context
// gives the transpiled proxy (see the `process` global in load()).
const sessionConstants = {
  ACCESS_TOKEN_COOKIE: "token",
  REFRESH_TOKEN_COOKIE: "refreshToken",
  ACCESS_TOKEN_MAX_AGE: 60 * 60,
  ACCESS_TOKEN_REFRESH_AHEAD_SECONDS: 60,
  REFRESH_TOKEN_MAX_AGE: 60 * 60 * 24 * 7,
  SESSION_COOKIE_OPTIONS: { httpOnly: true, secure: true, sameSite: "lax", path: "/" },
  apiBaseUrl: () => "https://api.example.test/api",
};
import type { Meal } from "../actions/meals.ts";

const require = createRequire(import.meta.url);

function load<T>(path: string, mocks: Record<string, unknown>, globals: Record<string, unknown> = {}): T {
  const { outputText } = ts.transpileModule(readFileSync(new URL(`../${path}`, import.meta.url), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports = {};
  runInNewContext(outputText, { exports, FormData, Headers, URL, atob, process: { env: { API_URL: "https://api.example.test" } },
    require: (name: string) => mocks[name] ?? require(name), ...globals });
  return exports as T;
}

test("recipe library, new and edit pages refresh expired tokens before rendering and preserve selected date", async () => {
  const { NextRequest } = require("next/server") as typeof import("next/server");
  for (const pathname of ["/recipes", "/recipes/new", "/recipes/7/edit"]) {
    const calls: string[] = [];
    const proxy = load<typeof import("../proxy.ts")>("proxy.ts", { "@/lib/server/authRefresh": refresh, "@/lib/server/sessionConstants": sessionConstants }, {
      fetch: async (url: string) => {
        calls.push(url);
        return Response.json({ data: { token: "new-access", refreshToken: "new-refresh" } });
      },
    });
    assert.ok(proxy.config.matcher.includes("/recipes/:path*"));
    const token = `header.${Buffer.from(JSON.stringify({ exp: 1 })).toString("base64url")}.signature`;
    const response = await proxy.proxy(new NextRequest(`https://example.test${pathname}?date=2026-11-10`, {
      headers: { cookie: `token=${token}; refreshToken=old-refresh; clientDate=2026-11-12; selectedDate=2026-11-10` },
    }));
    assert.deepEqual(calls, ["https://api.example.test/api/auth/refresh"]);
    assert.equal(response.cookies.get("token")?.value, "new-access");
    assert.equal(response.cookies.get("refreshToken")?.value, "new-refresh");
    assert.match(response.headers.get("x-middleware-request-cookie") ?? "", /clientDate=2026-11-12/);
    assert.match(response.headers.get("x-middleware-request-cookie") ?? "", /selectedDate=2026-11-10/);
  }
});

test("proxy refreshes a token that is valid but within the refresh-ahead window", async () => {
  const { NextRequest } = require("next/server") as typeof import("next/server");
  const calls: string[] = [];
  const proxy = load<typeof import("../proxy.ts")>("proxy.ts", { "@/lib/server/authRefresh": refresh, "@/lib/server/sessionConstants": sessionConstants }, {
    fetch: async (url: string) => {
      calls.push(url);
      return Response.json({ data: { token: "proactive-access", refreshToken: "proactive-refresh" } });
    },
  });
  // Still valid for another 30 seconds, but inside the 60-second window.
  const exp = Math.floor(Date.now() / 1000) + 30;
  const token = `header.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.signature`;
  const response = await proxy.proxy(new NextRequest("https://example.test/dashboard", {
    headers: { cookie: `token=${token}; refreshToken=old-refresh` },
  }));
  assert.deepEqual(calls, ["https://api.example.test/api/auth/refresh"]);
  assert.equal(response.cookies.get("token")?.value, "proactive-access");
});

test("proxy does not refresh a token well before expiry", async () => {
  const { NextRequest } = require("next/server") as typeof import("next/server");
  const calls: string[] = [];
  const proxy = load<typeof import("../proxy.ts")>("proxy.ts", { "@/lib/server/authRefresh": refresh, "@/lib/server/sessionConstants": sessionConstants }, {
    fetch: async (url: string) => { calls.push(url); return Response.json({}); },
  });
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const token = `header.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.signature`;
  const response = await proxy.proxy(new NextRequest("https://example.test/dashboard", {
    headers: { cookie: `token=${token}; refreshToken=old-refresh` },
  }));
  assert.deepEqual(calls, []);
  assert.equal(response.status, 200);
});

test("a recipe refresh rejection preserves its exact destination and query in recovery", async () => {
  const { NextRequest } = require("next/server") as typeof import("next/server");
  const proxy = load<typeof import("../proxy.ts")>("proxy.ts", { "@/lib/server/authRefresh": refresh, "@/lib/server/sessionConstants": sessionConstants }, {
    fetch: async () => Response.json({ message: "Expired" }, { status: 401 }),
  });
  const response = await proxy.proxy(new NextRequest("https://example.test/recipes/7/edit?date=2026-11-10", {
    headers: { cookie: "refreshToken=old-refresh" },
  }));
  assert.equal(response.status, 307);
  // Next 16's proxy adapter requires an absolute Location; a relative one
  // throws ERR_INVALID_URL at runtime. Assert the resolved destination so the
  // test still pins the exact path and query without pinning the host.
  const location = new URL(response.headers.get("location") ?? "");
  assert.equal(location.pathname, "/session-expired");
  assert.equal(location.searchParams.get("next"), "/recipes/7/edit?date=2026-11-10");
});

type Node = { type: unknown; props: Record<string, unknown> };
type Handler = (...args: unknown[]) => unknown;

function drawer(result: Record<string, unknown>, ingredientCount = 1) {
  const states: unknown[] = [];
  const pending: Promise<unknown>[] = [];
  let cursor = 0;
  const ingredient = { name: "Rice", quantity: 100, unit: "g" as const, calories: 10, protein: 0, carbs: 0.5, fat: 0 };
  const meal: Meal = {
    id: 1, user_id: 7, name: "Lunch", calories: 10, protein: 0, carbs: 0.5, fat: 0,
    date: "2026-11-10", created_at: "2026-11-10T12:00:00Z", serving_size: 1, serving_unit: "serving",
    ingredients: Array.from({ length: ingredientCount }, (_, index) => ({ ...ingredient, name: `Rice ${index}` })),
  };
  const { MealDetailDrawer } = load<{ MealDetailDrawer: (props: unknown) => Node }>("components/meals/MealDetailDrawer.tsx", {
    react: { ...React,
      useState: (initial: unknown) => {
        const slot = cursor++;
        if (!(slot in states)) states[slot] = initial;
        return [states[slot], (next: unknown) => { states[slot] = typeof next === "function" ? next(states[slot]) : next; }];
      },
      useTransition: () => [false, (work: () => Promise<unknown>) => { pending.push(work()); }],
    },
    "@/components/ui/sheet": { Sheet: "sheet", SheetContent: "sheet-content", SheetHeader: "header", SheetTitle: "h2", SheetFooter: "footer" },
    "@/components/ui/button": { Button: "button" },
    "@/components/ui/toast": { toast: { success: () => {} } },
    "@/actions/meals": { updateMeal: async () => result, deleteMeal: async () => ({ success: true }) },
    "@/components/meals/MealForm": { MealForm: "meal-form" },
    "@/components/meals/MealMismatchDialog": { MealMismatchDialog: "mismatch" },
    "@/components/providers/LocaleProvider": { useLocale: () => ({ t: (key: string) => key, locale: "ar" }) },
    "@/lib/i18n/serverErrors": { translateServerError: (_locale: unknown, message?: string) => message },
    "@/lib/i18n/dictionary": dictionary, "@/lib/utils": utils, "@/lib/nutrition/mealConsistency": consistency, "@/lib/nutrition/recipes": recipes,
  });
  let tree: Node;
  function render() { cursor = 0; tree = MealDetailDrawer({ meal, open: true, onOpenChange: () => {} }); }
  function nodes(value: unknown): Node[] {
    if (Array.isArray(value)) return value.flatMap(nodes);
    if (!value || typeof value !== "object" || !("props" in value)) return [];
    const node = value as Node;
    return [node, ...nodes(node.props.children)];
  }
  function find(predicate: (node: Node) => boolean) {
    const node = nodes(tree).find(predicate);
    assert.ok(node, "Expected rendered drawer control");
    return node;
  }
  render();
  async function update() {
    (find((node) => node.type === "button" && node.props.children === "editMeal").props.onClick as Handler)();
    render();
    const form = new FormData();
    for (const [key, value] of Object.entries({ name: "Lunch", calories: 100, protein: 0, carbs: 5, fat: 0, serving_size: 10, serving_unit: "serving" })) form.set(key, String(value));
    (find((node) => node.type === "meal-form").props.onSubmit as Handler)(form);
    await Promise.all(pending.splice(0));
    render();
  }
  return { find, update, nodes: () => nodes(tree) };
}

test("backend recipe consistency refusals remain visible while the meal edit form is open", async () => {
  const details = consistency.classifyMealConsistency({ calories: 100, protein: 0, carbs: 5, fat: 0 });
  assert.equal(details.status, "blocked");
  const ui = drawer({ code: "RECIPE_BLOCKED", details });
  await ui.update();
  assert.equal(ui.find((node) => node.type === "meal-form").props.recipeNutrition, true);
  const dialog = ui.find((node) => node.type === "mismatch");
  assert.equal(dialog.props.open, true);
  assert.equal((dialog.props.consistency as consistency.MealConsistency).status, "blocked");
});

test("recipe bounds refusals without consistency details show a localized inline error", async () => {
  const ui = drawer({ code: "RECIPE_BOUNDS", message: "Internal English message" });
  await ui.update();
  assert.equal(ui.find((node) => node.type === "meal-form").props.error, "recipeBounds");
  assert.equal(ui.find((node) => node.type === "mismatch").props.open, false);
});

test("a fifty-ingredient snapshot is rendered inside a capped, scrollable meal drawer", () => {
  const ui = drawer({}, 50);
  const content = ui.find((node) => node.type === "sheet-content");
  assert.match(String(content.props.className), /max-h-\[90dvh\]/);
  assert.match(String(content.props.className), /overflow-y-auto/);
  assert.equal(ui.nodes().filter((node) => node.type === "li").length, 50);
});
