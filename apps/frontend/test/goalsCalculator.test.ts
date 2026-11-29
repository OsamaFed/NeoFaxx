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

type Splits = typeof import("../lib/nutrition/macroSplits.ts");

function loadSplits(): Splits {
  return loadModule<Splits>("../lib/nutrition/macroSplits.ts", {});
}

function plain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

test("the shared macro splits keep the onboarding percentages", () => {
  const { MACRO_SPLITS, splitToPercentages, roundGrams } = loadSplits();
  assert.equal(MACRO_SPLITS.length, 4);
  assert.deepEqual(plain(splitToPercentages(MACRO_SPLITS[0])), {
    protein: 20,
    carbs: 50,
    fat: 30,
  });
  assert.equal(roundGrams(2000, 0.3, 9), 67);
});

test("the goals-page calculator applies the calculated calories and selected split", () => {
  type Applied = { calories: number; percentages: Record<string, number> };
  const applied: Applied[] = [];
  const applyHandlers: Array<() => void> = [];

  const mocks: Record<string, unknown> = {
    react: {
      ...React,
      useActionState: () => [{ result: { bmr: 1600, tdee: 2100 } }, () => {}, false],
    },
    "@/actions/auth": { calculateCalories: () => {} },
    "@/components/goals/MacroSplitPicker": {
      MacroSplitPicker: () => React.createElement("div", null, "split picker"),
      selectClassName: "select",
    },
    "@/components/ui/button": {
      Button: ({ children, onClick, type }: {
        children?: React.ReactNode;
        onClick?: () => void;
        type?: string;
      }) => {
        if (type === "button" && onClick) applyHandlers.push(onClick);
        return React.createElement("button", { type: type ?? "button", onClick }, children);
      },
    },
    "@/components/ui/input": { Input: "input" },
    "@/components/ui/label": { Label: "label" },
    "@/components/ui/NumericInput": { NumericInput: "input" },
    "@/components/providers/LocaleProvider": { useLocale: () => ({ t: (key: string) => key, locale: "en" }) },
    "@/lib/validation/goalsValidation": { goalsOverLimit: () => false },
    "@/lib/i18n/dictionary": { localizeDigits: (value: number) => String(value) },
    "@/lib/i18n/serverErrors": { translateServerError: (_locale: unknown, message?: string) => message ?? "somethingWentWrong" },
    "@/lib/limits": { MAX_CALORIES: 20000 },
    "@/lib/nutrition/macros": { gramsFor: () => ({ protein: 0, carbs: 0, fat: 0 }) },
    "@/lib/nutrition/macroSplits": loadSplits(),
  };

  const { GoalsCalculator } = loadModule<{
    GoalsCalculator: React.ComponentType<{ onApply: (values: Applied) => void }>;
  }>("../components/goals/GoalsCalculator.tsx", mocks, true);

  const html = renderToStaticMarkup(
    React.createElement(GoalsCalculator, { onApply: (values) => applied.push(values) }),
  );
  assert.match(html, /useCalculatedGoals/);
  assert.equal(applyHandlers.length, 1);
  applyHandlers[0]();

  assert.deepEqual(plain(applied), [
    { calories: 2100, percentages: { protein: 20, carbs: 50, fat: 30 } },
  ]);
});

test("applying calculator goals fills the save form that stays outside the calculator", () => {
  type Goals = { calories: number; protein: number; carbs: number; fat: number };
  type Applied = { calories: number; percentages: Record<string, number> };
  const initialGoals: Goals = { calories: 2000, protein: 150, carbs: 200, fat: 67 };

  // A small stateful React mock lets us re-render after onApply and inspect
  // the hidden macro inputs that saveGoals will actually receive.
  const slots: unknown[] = [];
  let cursor = 0;
  let apply: ((values: Applied) => void) | undefined;
  let toggle: (() => void) | undefined;
  const renderForm = (Form: React.ComponentType<{ goals: Goals }>) => {
    cursor = 0;
    return renderToStaticMarkup(React.createElement(Form, { goals: initialGoals }));
  };

  const mocks: Record<string, unknown> = {
    react: {
      ...React,
      useState: (initial: unknown) => {
        const index = cursor++;
        if (!(index in slots)) {
          slots[index] = typeof initial === "function" ? (initial as () => unknown)() : initial;
        }
        return [
          slots[index],
          (next: unknown) => {
            slots[index] =
              typeof next === "function"
                ? (next as (previous: unknown) => unknown)(slots[index])
                : next;
          },
        ];
      },
      useActionState: () => [{}, () => {}, false],
      useEffect: () => {},
    },
    "@/actions/goals": { saveGoals: () => {} },
    "@/components/auth/AuthLoader": { AuthLoader: () => null },
    "@/components/goals/GoalsCalculator": {
      GoalsCalculator: ({ onApply }: { onApply: (values: Applied) => void }) => {
        apply = onApply;
        return React.createElement("div", null, "calculator");
      },
    },
    "@/components/providers/LocaleProvider": { useLocale: () => ({ t: (key: string) => key }) },
    "@/components/ui/toast": { toast: { success: () => {} } },
    "@/components/ui/NumericInput": { NumericInput: "input" },
    "@/components/ui/button": {
      Button: ({
        children,
        onClick,
        ...props
      }: {
        children?: React.ReactNode;
        onClick?: () => void;
      }) => {
        if (children === "calculateMyGoals" && onClick) toggle = onClick;
        return React.createElement("button", props, children);
      },
    },
    "@/components/ui/label": { Label: "label" },
    "@/components/onboarding/MacroEditor": {
      MacroEditor: () => React.createElement("div", null, "editor"),
    },
    "@/lib/limits": { MAX_CALORIES: 20000 },
    "@/lib/validation/goalsValidation": { goalsOverLimit: () => false, validateGoals: () => null },
    "@/lib/i18n/serverErrors": { translateServerError: (_locale: unknown, message?: string) => message ?? "somethingWentWrong" },
    "@/lib/nutrition/macros": loadModule<typeof import("../lib/nutrition/macros.ts")>("../lib/nutrition/macros.ts", {
      "@/lib/limits": { MAX_MACRO_GRAMS: 5000 },
    }),
  };

  const { GoalsForm } = loadModule<{
    GoalsForm: React.ComponentType<{ goals: Goals }>;
  }>("../components/goals/GoalsForm.tsx", mocks, true);

  assert.doesNotMatch(renderForm(GoalsForm), /calculator/, "the panel starts closed");
  assert.ok(toggle, "the calculate button must open the panel");
  toggle();
  assert.match(renderForm(GoalsForm), /calculator/, "opening renders the calculator");

  assert.ok(apply, "the calculator must expose its apply callback");
  apply({ calories: 2100, percentages: { protein: 20, carbs: 50, fat: 30 } });

  const after = renderForm(GoalsForm);
  assert.doesNotMatch(after, /calculator/, "applying closes the calculator panel");
  assert.match(after, /value="2100"/);
  assert.match(after, /name="protein" value="105"/);
  assert.match(after, /name="carbs" value="263"/);
  assert.match(after, /name="fat" value="70"/);
});

test("macro split percentages use Arabic digits in the Arabic UI", () => {
  const dictionary = loadModule<typeof import("../lib/i18n/dictionary.ts")>(
    "../lib/i18n/dictionary.ts",
    {},
  );
  const mocks: Record<string, unknown> = {
    "motion/react": { motion: { button: "button", p: "p" } },
    "@/components/ui/label": { Label: "label" },
    "@/components/providers/LocaleProvider": {
      useLocale: () => ({ t: (key: string) => key, locale: "ar" }),
    },
    "@/lib/i18n/dictionary": { localizeDigits: dictionary.localizeDigits },
    "@/lib/nutrition/macroSplits": loadSplits(),
    "@/lib/utils": { cn: (...values: unknown[]) => values.filter(Boolean).join(" ") },
  };

  const { MacroSplitPicker } = loadModule<{
    MacroSplitPicker: React.ComponentType<{
      value: string;
      onChange: (id: string) => void;
      calories: number;
    }>;
  }>("../components/goals/MacroSplitPicker.tsx", mocks, true);

  const html = renderToStaticMarkup(
    React.createElement(MacroSplitPicker, {
      value: "balanced",
      onChange: () => {},
      calories: 2000,
    }),
  );
  assert.match(html, /٥٠%/);
  assert.match(html, /٢٠%/);
  assert.match(html, /٣٠%/);
});
