import assert from "node:assert/strict";
import { readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import test from "node:test";

import { backHrefFor, isAppRoute } from "../lib/backTargets.ts";

// The bug this guards: a route with no back target fell through to "/", so the
// arrow took a signed-in user to the landing page and looked like a sign-out.
// It shipped twice. These tests check every route that exists on disk, so a new
// page cannot reintroduce it silently.

const APP_DIR = new URL("../app", import.meta.url).pathname;

function routePaths(dir = APP_DIR): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      found.push(...routePaths(full));
    } else if (entry === "page.tsx") {
      const route = relative(APP_DIR, dir)
        .replace(/^\((app|auth)\)\/?/, "")
        .replace(/\/$/, "");
      found.push(route ? `/${route}` : "/");
    }
  }
  return found;
}

const ROUTES = routePaths();

test("the route walk actually finds the app's pages", () => {
  assert.ok(ROUTES.length >= 15, `only found ${ROUTES.length} routes`);
  assert.ok(ROUTES.includes("/dashboard"));
  assert.ok(ROUTES.includes("/recipes/[id]/edit"));
});

test("no route in the signed-in app sends the back arrow to the landing page", () => {
  for (const route of ROUTES) {
    if (!isAppRoute(route)) continue;
    assert.notEqual(backHrefFor(route), "/", `${route} falls back to the landing page`);
  }
});

test("every route on disk resolves to a real destination", () => {
  for (const route of ROUTES) {
    const href = backHrefFor(route);
    if (href === null) continue;
    assert.ok(href.startsWith("/"), `${route} resolved to ${href}`);
    // A destination must itself be a route (or a route pattern), not a typo.
    const known = ROUTES.some((candidate) =>
      candidate === href || (candidate.includes("[") && backHrefFor(candidate) !== undefined)
    );
    assert.ok(known, `${route} points at ${href}, which is not a route`);
  }
});

test("editing a saved meal returns to the saved-meals list", () => {
  assert.equal(backHrefFor("/recipes/42/edit"), "/recipes");
});

test("the saved-meals list returns to meals", () => {
  assert.equal(backHrefFor("/recipes"), "/meals");
});

test("creating a saved meal returns to the list", () => {
  assert.equal(backHrefFor("/recipes/new"), "/recipes");
});

test("tab roots hide the control", () => {
  assert.equal(backHrefFor("/"), null);
  assert.equal(backHrefFor("/dashboard"), null);
  assert.equal(backHrefFor("/meals"), null);
  assert.equal(backHrefFor("/account"), null);
});

test("the meals analysis range returns to the dashboard", () => {
  assert.equal(backHrefFor("/meals", true), "/dashboard");
});

test("an unlisted app route falls back to the dashboard, never the landing page", () => {
  assert.equal(backHrefFor("/recipes/7/unknown"), "/dashboard");
  assert.equal(backHrefFor("/dashboard/settings"), "/dashboard");
  assert.equal(backHrefFor("/meals/whatever"), "/dashboard");
});

test("public routes keep their existing targets", () => {
  assert.equal(backHrefFor("/login"), "/");
  assert.equal(backHrefFor("/register"), "/");
  assert.equal(backHrefFor("/onboarding/goals"), "/onboarding/experience");
  assert.equal(backHrefFor("/onboarding/calculator"), "/onboarding/experience");
});

test("a path that merely starts with an app name is not treated as an app route", () => {
  // /mealsomething must not match the /meals prefix.
  assert.equal(isAppRoute("/mealsomething"), false);
  assert.equal(isAppRoute("/meals"), true);
  assert.equal(isAppRoute("/meals/history"), true);
});
