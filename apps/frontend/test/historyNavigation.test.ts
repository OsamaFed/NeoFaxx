import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);

function loadBackTargets() {
  const source = readFileSync(new URL("../lib/backTargets.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports: Record<string, unknown> = {};
  runInNewContext(outputText, { exports, require });
  return exports;
}

function renderHistory(locale: string, url = "/meals/history") {
  const { pathname, searchParams } = new URL(url, "https://neofax.test");
  const mocks: Record<string, unknown> = {
    "next/link": { default: "a" },
    "next/navigation": {
      usePathname: () => pathname,
      useSearchParams: () => searchParams,
      useRouter: () => ({}),
    },
    "@/components/providers/LocaleProvider": { useLocale: () => ({ locale, t: (key: string) => key }) },
    "@/components/providers/SelectedDateProvider": {
      useSelectedDate: () => ({ today: "2026-11-10", setSelectedDate: () => {} }),
    },
    "@/components/meals/MealSection": { MealSection: () => null },
    "@/components/ui/button": { Button: "button" },
    "@/actions/meals": {},
    "@/lib/i18n/dictionary": {},
    "@/lib/utils": { formatDetailedDate: (date: string) => date },
    // BackButton resolves its href through this module; load the real one so
    // these tests keep asserting the actual routing table.
    "@/lib/backTargets": loadBackTargets(),
  };
  function load(path: string) {
    const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    });
    const exports: Record<string, React.ComponentType<{
      initialMeals?: never[]; initialNextCursor?: null;
      meals?: never[]; startDate?: string; endDate?: string;
    }>> = {};
    runInNewContext(outputText, { exports, require: (id: string) => mocks[id] ?? require(id) });
    return exports;
  }
  const range = load("components/meals/MealsRangeContent.tsx");
  mocks["@/components/meals/MealsRangeContent"] = range;
  const { BackButton } = load("components/layout/BackButton.tsx");
  const { MealsHistoryContent } = load("components/meals/MealsHistoryContent.tsx");
  return renderToStaticMarkup(createElement("div", null,
    createElement("header", null, createElement(BackButton)),
    pathname === "/meals/history"
      ? createElement(MealsHistoryContent, { initialMeals: [], initialNextCursor: null })
      : searchParams.has("from")
        ? createElement(range.MealsRangeContent, {
          meals: [], startDate: searchParams.get("from")!, endDate: searchParams.get("to")!,
        })
        : null,
  ));
}

for (const locale of ["ar", "en"]) {
  test(`history has one back control returning to meals (${locale})`, () => {
    const html = renderHistory(locale);
    assert.equal((html.match(/aria-label="back"/g) ?? []).length, 1);
    assert.match(html, /href="\/meals"/);
    assert.doesNotMatch(html, /href="\/"/);
  });
  for (const from of ["2026-11-04", "2026-10-11"]) {
    test(`analysis ${from} has its only back arrow in the top bar (${locale})`, () => {
      const html = renderHistory(locale, `/meals?from=${from}&to=2026-11-10`);
      assert.equal((html.match(/aria-label="back"/g) ?? []).length, 1);
      assert.match(html, /<header><a href="\/dashboard"/);
      assert.doesNotMatch(html, /<button/);
    });
  }
  test(`single-day meals remains a root tab (${locale})`, () => {
    assert.doesNotMatch(renderHistory(locale, "/meals?date=2026-11-10"), /aria-label="back"/);
  });
}
