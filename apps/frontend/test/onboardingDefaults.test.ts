import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);

function loadModule<T>(file: string, mocks: Record<string, unknown>, jsx = false): T {
  const source = readFileSync(new URL(file, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      ...(jsx ? { jsx: ts.JsxEmit.ReactJSX } : {}),
    },
  });
  const exports: Record<string, unknown> = {};
  runInNewContext(outputText, {
    exports,
    require: (id: string) => mocks[id] ?? require(id),
  });
  return exports as T;
}

type Macros = typeof import("../lib/nutrition/macros.ts");
type Goals = Record<"calories" | "protein" | "carbs" | "fat", number>;

const EXPECTED: Goals = { calories: 2000, protein: 150, carbs: 200, fat: 67 };

// Values produced inside the vm context have a different Object prototype.
function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function loadMacros(): Macros {
  return loadModule<Macros>("../lib/nutrition/macros.ts", {
    "@/lib/limits": { MAX_MACRO_GRAMS: 5000 },
  });
}

function renderChoice(options: {
  profile: { id: number } | null;
  status?: "authenticated" | "unauthenticated" | "unreachable" | "refreshable";
  saveResult?: { success?: boolean; message?: string };
}) {
  const calls = { pushes: [] as string[], saved: [] as Goals[], pending: [] as Goals[] };
  const handlers: Array<() => Promise<void> | void> = [];
  const wrappers = Object.fromEntries(
    ["Card", "CardContent", "CardDescription", "CardHeader", "CardTitle"].map((name) => [name, "div"]),
  );

  const mocks: Record<string, unknown> = {
    react: { ...React, useState: (initial: unknown) => [initial, () => {}] },
    "next/navigation": { useRouter: () => ({ push: (path: string) => calls.pushes.push(path) }) },
    "@/actions/auth": {
      getSessionStatus: async () =>
        options.status ?? (options.profile ? "authenticated" : "unauthenticated"),
    },
    "@/actions/goals": {
      upsertGoals: async (goals: Goals) => {
        calls.saved.push(goals);
        return options.saveResult ?? { success: true };
      },
    },
    "@/lib/onboarding": { savePendingGoals: (goals: Goals) => calls.pending.push(goals) },
    "@/lib/i18n/serverErrors": { translateServerError: (_locale: unknown, message?: string) => message ?? "somethingWentWrong" },
    "@/lib/nutrition/macros": loadMacros(),
    "@/components/ui/button": {
      Button: ({ children, onClick, disabled }: {
        children?: React.ReactNode;
        onClick?: () => Promise<void> | void;
        disabled?: boolean;
      }) => {
        if (onClick) handlers.push(onClick);
        return React.createElement("button", { type: "button", onClick, disabled }, children);
      },
    },
    "@/components/ui/card": wrappers,
    "@/components/providers/LocaleProvider": { useLocale: () => ({ t: (key: string) => key }) },
  };

  const Choice = loadModule<{ default: React.ComponentType }>(
    "../components/onboarding/GoalsMethodChoice.tsx",
    mocks,
    true,
  ).default;
  const html = renderToStaticMarkup(React.createElement(Choice));
  return { html, handlers, calls };
}

test("default goals are 2000 kcal split 40% carbs / 30% protein / 30% fat", () => {
  const macros = loadMacros();
  assert.deepEqual(plain(macros.SUGGESTED_GOALS), EXPECTED);

  const percentages = macros.percentFromGramsFor(EXPECTED.calories, EXPECTED);
  assert.ok(Math.abs(percentages.carbs - 40) < 0.5);
  assert.ok(Math.abs(percentages.protein - 30) < 0.5);
  assert.ok(Math.abs(percentages.fat - 30) < 0.5);
});

test("the default-goals copy exists in both locales with its numeric placeholders", () => {
  type DictionaryModule = typeof import("../lib/i18n/dictionary.ts");
  const { dictionary, t } = loadModule<DictionaryModule>("../lib/i18n/dictionary.ts", {});

  for (const locale of ["en", "ar"] as const) {
    const copy = dictionary[locale];
    assert.match(copy.useDefaultGoals, /\S/);
    for (const key of ["calories", "carbs", "protein", "fat"]) {
      assert.match(copy.defaultGoalsDescription, new RegExp(`\\{${key}\\}`));
    }
  }
  assert.match(
    t("ar", "defaultGoalsDescription", { calories: 2000, carbs: 40, protein: 30, fat: 30 }),
    /٢٠٠٠/,
  );
});

test("the choice page offers the default goals as a third option", () => {
  const { html, handlers } = renderChoice({ profile: { id: 7 } });
  assert.match(html, /calculateMyGoals/);
  assert.match(html, /knowMyGoals/);
  assert.match(html, /useDefaultGoals/);
  assert.equal(handlers.length, 3);
});

test("a signed-in user gets the preset saved and lands on the dashboard", async () => {
  const { handlers, calls } = renderChoice({ profile: { id: 7 } });
  await handlers[2]();
  assert.deepEqual(plain(calls.saved), [EXPECTED]);
  assert.deepEqual(calls.pending, []);
  assert.deepEqual(calls.pushes, ["/dashboard"]);
});

test("a guest carries the preset to registration", async () => {
  const { handlers, calls } = renderChoice({ profile: null });
  await handlers[2]();
  assert.deepEqual(plain(calls.pending), [EXPECTED]);
  assert.deepEqual(calls.saved, []);
  assert.deepEqual(calls.pushes, ["/register"]);
});

test("a failed save leaves the user on onboarding", async () => {
  const { handlers, calls } = renderChoice({
    profile: { id: 7 },
    saveResult: { success: false, message: "Unable to save goals" },
  });
  await handlers[2]();
  assert.deepEqual(calls.pushes, []);
});

test("an unreachable API is not mistaken for a guest", async () => {
  const { handlers, calls } = renderChoice({ profile: { id: 7 }, status: "unreachable" });
  await handlers[2]();
  assert.deepEqual(calls.pushes, []);
  assert.deepEqual(calls.saved, []);
  assert.deepEqual(calls.pending, []);
});
