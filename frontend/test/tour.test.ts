import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { dictionary } from "../lib/i18n/dictionary/index.ts";
import { TOUR_STEPS, isTourPath, tourStepForPath } from "../lib/tour/steps.ts";
import {
  clearTour,
  getTourDoneSnapshot,
  getTourPathStep,
  getTourStep,
  isTourDone,
  markTourDone,
  setTourPathStep,
  setTourStep,
} from "../lib/tour/storage.ts";

function fakeStorage(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => {
      values.delete(key);
    },
    setItem: (key, value) => {
      values.set(key, String(value));
    },
  };
}

test("every guided-tour step has copy in both languages and a real anchor", () => {
  const anchorFiles = [
    "components/layout/BottomNav.tsx",
    "components/meals/MealsContent.tsx",
    "components/dashboard/DashboardContent.tsx",
    "components/recipes/RecipeLibrary.tsx",
  ];
  const root = new URL("../", import.meta.url);
  const anchors = new Set<string>();
  for (const file of anchorFiles) {
    const source = readFileSync(new URL(file, root), "utf8");
    for (const match of source.matchAll(/data-tour="([^"]+)"/g)) {
      if (match[1]) anchors.add(match[1]);
    }
  }

  assert.ok(TOUR_STEPS.length > 1);
  for (const step of TOUR_STEPS) {
    assert.ok(anchors.has(step.target), `no component renders data-tour="${step.target}"`);
    for (const locale of ["en", "ar"] as const) {
      assert.ok(dictionary[locale][step.titleKey], `${locale} missing ${step.titleKey}`);
      assert.ok(dictionary[locale][step.bodyKey], `${locale} missing ${step.bodyKey}`);
    }
  }
});

test("step lookup follows the current route", () => {
  assert.equal(tourStepForPath("/dashboard"), 0);
  assert.equal(tourStepForPath("/meals"), 1);
  assert.equal(tourStepForPath("/recipes"), TOUR_STEPS.length - 1);
  assert.equal(tourStepForPath("/account"), -1);
  assert.equal(isTourPath("/dashboard"), true);
  assert.equal(isTourPath("/goals"), false);
});

test("finishing the tour marks it done in localStorage and drops the tab step", () => {
  const local = fakeStorage();
  const session = fakeStorage();
  setTourStep("user-a", 2, session);

  assert.equal(isTourDone("user-a", local), false);
  markTourDone("user-a", local, session);

  assert.equal(isTourDone("user-a", local), true);
  assert.equal(getTourStep("user-a", session), null);
  // A later setTourStep must not undo the permanent "done" flag.
  setTourStep("user-a", 3, session);
  assert.equal(isTourDone("user-a", local), true);
});

test("clearTour resets the done flag, the step and per-page steps", () => {
  const local = fakeStorage();
  const session = fakeStorage();
  markTourDone("user-a", local, session);
  setTourStep("user-a", 4, session);
  setTourPathStep("user-a", "/dashboard", 3, session);

  clearTour("user-a", local, session);

  assert.equal(isTourDone("user-a", local), false);
  assert.equal(getTourStep("user-a", session), null);
  assert.equal(getTourPathStep("user-a", "/dashboard", session), null);
});

test("per-page steps resume the exact dashboard step after back navigation", () => {
  const session = fakeStorage();
  assert.equal(getTourPathStep("user-a", "/dashboard", session), null);
  setTourPathStep("user-a", "/dashboard", 3, session);
  assert.equal(getTourPathStep("user-a", "/dashboard", session), 3);
  assert.equal(getTourPathStep("user-a", "/meals", session), null);

  // Corruption in the user's actual key must not turn into a bogus step.
  for (const raw of ["{not json", "null", '{"/dashboard":-1}', '{"/dashboard":"3"}', '{"/dashboard":1.5}']) {
    session.setItem("neofax.tour.v1.user-a.paths", raw);
    assert.equal(getTourPathStep("user-a", "/dashboard", session), null);
  }
});

test("tour navigation stays light: routes are prefetched without remounting the page", () => {
  const root = new URL("../", import.meta.url);
  const transition = readFileSync(
    new URL("components/layout/PageTransition.tsx", root),
    "utf8"
  );
  const tour = readFileSync(new URL("components/tour/Tour.tsx", root), "utf8");

  // A pathname key here unmounts every page (charts included) on each step.
  assert.doesNotMatch(transition, /key=\{pathname\}/);
  assert.match(tour, /router\.prefetch\(/);
});

test("the modal tour keeps focus inside the card and follows viewport changes", () => {
  const root = new URL("../", import.meta.url);
  const tour = readFileSync(new URL("components/tour/Tour.tsx", root), "utf8");
  const transition = readFileSync(
    new URL("components/layout/PageTransition.tsx", root),
    "utf8"
  );

  // The overlay is modal: clicks outside the card are intentionally blocked.
  assert.match(tour, /className="fixed inset-0 z-50"/);
  assert.match(tour, /aria-modal="true"/);
  // Shift+Tab from the initially focused card wraps to the last button.
  assert.match(tour, /document\.activeElement === first \|\| document\.activeElement === card/);
  // The fallback card also needs to follow viewport changes without an anchor.
  assert.match(tour, /window\.addEventListener\("resize", measure\)/);
  assert.match(tour, /window\.removeEventListener\("resize", measure\)/);

  // The first render is not a navigation, and overlapping animations are stopped.
  assert.match(transition, /lastPath\.current === pathname/);
  assert.match(transition, /controls\.stop\(\)/);
});

test("a corrupt or negative step is ignored", () => {
  const session = fakeStorage();
  assert.equal(getTourStep("user-a", session), null);
  for (const raw of ["not-a-number", "-1", "1.5", "Infinity"]) {
    session.setItem("neofax.tour.v1.user-a.step", raw);
    assert.equal(getTourStep("user-a", session), null);
  }
  setTourStep("user-a", 1, session);
  assert.equal(getTourStep("user-a", session), 1);
});

test("tour state is isolated by authenticated user and ignores legacy global keys", () => {
  const local = fakeStorage();
  const session = fakeStorage();
  local.setItem("neofax.tour.v1.done", "1");
  session.setItem("neofax.tour.v1.step", "3");
  session.setItem("neofax.tour.v1.paths", '{"/dashboard":3}');
  assert.equal(isTourDone("new-user", local), false);
  assert.equal(getTourStep("new-user", session), null);
  assert.equal(getTourPathStep("new-user", "/dashboard", session), null);
  markTourDone("first-user", local, session);
  setTourStep("first-user", 2, session);
  assert.equal(isTourDone("first-user", local), true);
  assert.equal(isTourDone("second-user", local), false);
  assert.equal(getTourStep("second-user", session), null);
  clearTour("second-user", local, session);
  assert.equal(isTourDone("first-user", local), true);
});

test("progress, completion and restart only affect the selected account", () => {
  const local = fakeStorage();
  const session = fakeStorage();
  for (const [user, step] of [["first-user", 3], ["second-user", 1]] as const) {
    setTourStep(user, step, session);
    setTourPathStep(user, "/dashboard", step, session);
    setTourPathStep(user, "/meals", 1, session);
  }
  assert.equal(getTourStep("first-user", session), 3);
  assert.equal(getTourStep("second-user", session), 1);
  assert.equal(getTourPathStep("first-user", "/dashboard", session), 3);
  assert.equal(getTourPathStep("second-user", "/dashboard", session), 1);

  markTourDone("first-user", local, session);
  assert.equal(getTourPathStep("first-user", "/dashboard", session), null);
  assert.equal(getTourStep("second-user", session), 1);
  assert.equal(getTourPathStep("second-user", "/dashboard", session), 1);
  markTourDone("second-user", local, session);
  setTourStep("second-user", 4, session);
  setTourPathStep("second-user", "/recipes", 4, session);

  clearTour("first-user", local, session);
  assert.equal(isTourDone("first-user", local), false);
  assert.equal(isTourDone("second-user", local), true);
  assert.equal(getTourStep("second-user", session), 4);
  assert.equal(getTourPathStep("second-user", "/recipes", session), 4);
});

test("missing identity defers the tour and cannot read or change another account", () => {
  const local = fakeStorage();
  const session = fakeStorage();
  markTourDone("user-a", local, session);
  setTourStep("user-a", 3, session);
  setTourPathStep("user-a", "/dashboard", 3, session);
  const before = [local.length, session.length];

  for (const userId of [null, undefined, "", "   "]) {
    assert.equal(getTourDoneSnapshot(userId), true, "do not show an undismissable tour");
    assert.equal(getTourStep(userId, session), null);
    assert.equal(getTourPathStep(userId, "/dashboard", session), null);
    markTourDone(userId, local, session);
    setTourStep(userId, 1, session);
    setTourPathStep(userId, "/meals", 1, session);
    clearTour(userId, local, session);
  }
  assert.deepEqual([local.length, session.length], before);
  assert.equal(isTourDone("user-a", local), true);
  assert.equal(getTourStep("user-a", session), 3);
  assert.equal(getTourPathStep("user-a", "/dashboard", session), 3);
});

test("encoded account identifiers do not collide", () => {
  const local = fakeStorage();
  const session = fakeStorage();
  markTourDone("user/a", local, session);
  setTourStep("user/a", 2, session);
  setTourPathStep("user/a", "/dashboard", 3, session);
  assert.equal(isTourDone("user%2Fa", local), false);
  assert.equal(getTourStep("user%2Fa", session), null);
  assert.equal(getTourPathStep("user%2Fa", "/dashboard", session), null);
  clearTour("user%2Fa", local, session);
  assert.equal(isTourDone("user/a", local), true);
  assert.equal(getTourStep("user/a", session), 2);
});
