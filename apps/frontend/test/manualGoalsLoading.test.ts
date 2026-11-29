import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { runInNewContext } from "node:vm";
import test from "node:test";
import * as React from "react";
import ts from "typescript";

const require = createRequire(import.meta.url);

for (const outcome of ["saved", "guest", "rejected", "throws"]) {
  test(`manual goals loading covers profile lookup and navigation: ${outcome}`, async () => {
    const events: unknown[] = [];
    let stateIndex = 0;
    const source = readFileSync(new URL("../components/onboarding/ManualGoalsForm.tsx", import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    });
    const mocks: Record<string, unknown> = {
      react: { useState: (initial: unknown) => {
        const index = stateIndex++;
        return [typeof initial === "function" ? initial() : initial, (value: unknown) => {
          if (index === 0) events.push(value);
        }];
      } },
      "next/link": { default: "a" },
      "next/navigation": { useRouter: () => ({ push: (url: string) => events.push(url) }) },
      "@/actions/auth": { getProfile: async () => {
        assert.deepEqual(events, [true], "loading must start before profile lookup");
        if (outcome === "throws") throw new Error("offline");
        return outcome === "guest" ? null : { id: 1 };
      } },
      "@/actions/goals": { upsertGoals: async () => ({ success: outcome === "saved", message: "failed" }) },
      "@/components/providers/LocaleProvider": { useLocale: () => ({ t: (key: string) => key }) },
      "@/lib/onboarding": { savePendingGoals: () => events.push("stored") },
      "@/lib/nutrition/macros": { DEFAULT_MACRO_PERCENTAGES: {}, toNumber: () => 2000, gramsFor: () => ({ protein: 150, carbs: 200, fat: 67 }) },
      "@/lib/validation/goalsValidation": { goalsOverLimit: () => false, parseGoalFormData: () => ({}), validateGoals: () => null },
      "@/lib/i18n/serverErrors": { translateServerError: () => "failed" },
    };
    const exports = {} as { default: () => React.ReactElement };
    runInNewContext(outputText, {
      exports, FormData: class {},
      require: (id: string) => mocks[id] ?? (id.startsWith("@/") ? new Proxy({}, { get: (_, name) => String(name) }) : require(id)),
    });
    type Node = React.ReactElement<{ children?: Node | Node[]; onSubmit?: (event: unknown) => Promise<void> }>;
    function findForm(node: Node): Node | undefined {
      if (!React.isValidElement(node)) return;
      if (node.type === "form") return node;
      for (const child of React.Children.toArray(node.props.children)) {
        const found = findForm(child as Node);
        if (found) return found;
      }
    }
    await findForm(exports.default() as Node)!.props.onSubmit!({ preventDefault() {}, currentTarget: {} });
    assert.deepEqual(events, outcome === "saved" ? [true, "/dashboard"]
      : outcome === "guest" ? [true, "stored", "/register"] : [true, false]);
  });
}
