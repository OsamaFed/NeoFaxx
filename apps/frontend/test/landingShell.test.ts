import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as React from "react";
import ts from "typescript";

const require = createRequire(import.meta.url);

function load(path: string, mocks: Record<string, unknown>, globals: Record<string, unknown> = {}) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports: Record<string, (props?: unknown) => React.ReactElement<Record<string, unknown>>> = {};
  runInNewContext(outputText, {
    exports,
    require: (id: string) => mocks[id] ?? require(id),
    ...globals,
  });
  return exports;
}

function elements(node: React.ReactNode): React.ReactElement<Record<string, unknown>>[] {
  if (!React.isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...React.Children.toArray(node.props.children as React.ReactNode).flatMap(elements)];
}

test("the landing route keeps only the small locale provider and public top bar", () => {
  let pathname = "/";
  const { AppShell } = load("components/providers/AppShell.tsx", {
    react: React,
    "next/dynamic": { default: () => "FullAppShell" },
    "next/navigation": { usePathname: () => pathname },
    "@/components/layout/PublicTopBar": { PublicTopBar: "PublicTopBar" },
    "@/components/providers/StaticLocaleProvider": { StaticLocaleProvider: "StaticLocaleProvider" },
  });

  let tree = elements(AppShell({ locale: "en", isLoggedIn: false, children: "page" }));
  const staticProvider = tree.find((element) => element.type === "StaticLocaleProvider");
  assert.equal(staticProvider?.key, "en");
  assert.ok(tree.some((element) => element.type === "PublicTopBar"));
  assert.ok(!tree.some((element) => element.type === "FullAppShell"));

  pathname = "/login";
  tree = elements(AppShell({ locale: "ar", isLoggedIn: false, children: "page" }));
  assert.ok(tree.some((element) => element.type === "FullAppShell"));
  assert.ok(!tree.some((element) => element.type === "PublicTopBar"));
});

test("the full shell remounts its locale provider when the server locale changes", () => {
  const { FullAppShell } = load("components/providers/FullAppShell.tsx", {
    react: React,
    "@/components/layout/AppTopBar": { AppTopBar: "AppTopBar" },
    "@/components/providers/FullLocaleProvider": { FullLocaleProvider: "FullLocaleProvider" },
    "@/components/providers/RouteToaster": { RouteToaster: "RouteToaster" },
    "@/components/providers/VercelInsights": { VercelInsights: "VercelInsights" },
  });

  const tree = elements(FullAppShell({ locale: "ar", isLoggedIn: false, children: "page" }));
  const fullProvider = tree.find((element) => element.type === "FullLocaleProvider");
  assert.equal(fullProvider?.key, "ar");
  for (const type of ["AppTopBar", "RouteToaster", "VercelInsights"]) {
    assert.ok(tree.some((element) => element.type === type), `${type} must stay in the full shell`);
  }
});

test("the static provider translates only landing client strings and persists the toggle", () => {
  const events: string[] = [];
  const effects: Array<() => void> = [];
  let locale = "en";
  const documentElement: Record<string, string> = {};
  const { StaticLocaleProvider } = load(
    "components/providers/StaticLocaleProvider.tsx",
    {
      react: {
        ...React,
        useState: (initial: string) => [initial, (next: string) => { locale = next; }],
        useEffect: (effect: () => void) => { effects.push(effect); },
        useTransition: () => [false, (transition: () => void) => transition()],
      },
      "@/actions/locale": { setLocale: (next: string) => events.push(next) },
      "@/components/providers/LocaleContext": {
        LocaleContext: { Provider: "LocaleContextProvider" },
      },
    },
    { document: { documentElement } },
  );

  const element = StaticLocaleProvider({ locale, children: "page" });
  const value = element.props.value as Record<string, unknown>;
  const t = value.t as (key: string) => string;
  assert.equal(t("appName"), "NeoFax");
  assert.equal(t("switchLanguage"), "Switch to Arabic");
  assert.equal(t("footerSocials"), "Socials");
  assert.equal(t("toggleTheme"), "Toggle theme");
  assert.equal(t("errorTitle"), "We couldn't load this page.");

  (value.toggleLocale as () => void)();
  assert.deepEqual(events, ["ar"]);

  // React rerenders after the state update, then runs its document effect.
  StaticLocaleProvider({ locale, children: "page" });
  effects[1]();
  assert.equal(documentElement.lang, "ar");
  assert.equal(documentElement.dir, "rtl");
});

test("the stable locale hook module stays a lightweight facade", () => {
  const facade = readFileSync(new URL("../components/providers/LocaleProvider.tsx", import.meta.url), "utf8");
  const staticProvider = readFileSync(new URL("../components/providers/StaticLocaleProvider.tsx", import.meta.url), "utf8");
  const layout = readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8");

  assert.match(facade, /export \{ useLocale \} from "@\/components\/providers\/LocaleContext"/);
  assert.doesNotMatch(facade, /i18n\/dictionary/);
  assert.doesNotMatch(staticProvider, /t as translate/);
  assert.match(layout, /<AppShell/);
  assert.doesNotMatch(layout, /<LocaleProvider|<AppTopBar|<RouteToaster|<VercelInsights/);
});
