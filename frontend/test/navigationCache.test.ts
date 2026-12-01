import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as React from "react";
import ts from "typescript";
import { isDateString } from "../lib/utils.ts";

const require = createRequire(import.meta.url);

function load(path: string, mocks: Record<string, unknown>, globals: Record<string, unknown> = {}) {
  const source = readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports: Record<string, (props?: unknown) => React.ReactElement> = {};
  runInNewContext(outputText, { exports, require: (id: string) => mocks[id] ?? require(id), ...globals });
  return exports;
}

function dateProvider(initialDate = "2026-11-26") {
  const events: string[] = [];
  const { SelectedDateProvider } = load("components/providers/SelectedDateProvider.tsx", {
    react: {
      ...React,
      useState: (value: unknown) => [value, () => {}],
      useRef: (current: unknown) => ({ current }),
      useCallback: (fn: unknown) => fn,
    },
    "next/navigation": { useRouter: () => ({ refresh: () => events.push("refresh") }) },
    "@/lib/utils": { isDateString },
    "@/lib/date/selectedDate": { setSelectedDateCookie: (date: string, today: string) => events.push(`${date}|${today}`) },
  });
  const result = SelectedDateProvider({ initialDate, initialToday: "2026-11-26", children: null });
  const { value } = result.props as { value: { setSelectedDate: (date: string) => void; syncToday: (date: string) => void } };
  return { ...value, events };
}

test("effective selection changes persist before invalidation; adopting the same date is a no-op", () => {
  const provider = dateProvider();
  provider.setSelectedDate("2026-11-26");
  provider.setSelectedDate("2026-02-30");
  assert.deepEqual(provider.events, []);
  provider.setSelectedDate("2026-11-25");
  provider.setSelectedDate("2026-11-25");
  assert.deepEqual(provider.events, ["2026-11-25|2026-11-26", "refresh"]);
  provider.setSelectedDate("2026-11-26");
  assert.deepEqual(provider.events.slice(2), ["2026-11-26|2026-11-26", "refresh"]);
});

test("midnight rolls today forward and leaves the single invalidation to ClientDate", () => {
  const provider = dateProvider();
  provider.syncToday("2026-11-27");
  provider.syncToday("2026-11-27");
  provider.setSelectedDate("2026-11-27");
  assert.deepEqual(provider.events, ["2026-11-27|2026-11-27"]);
});

test("midnight restamps an explicit past day so server and provider continue to agree", () => {
  const provider = dateProvider("2026-11-20");
  provider.syncToday("2026-11-27");
  provider.setSelectedDate("2026-11-20");
  assert.deepEqual(provider.events, ["2026-11-20|2026-11-27"]);
});

test("ClientDate refreshes once at midnight without a focus event, then coalesces focus/visibility", () => {
  let today = "2026-11-26";
  let timer: (() => void) | undefined;
  const listeners = new Map<string, () => void>();
  const cleanups: (() => void)[] = [];
  const events: string[] = [];
  const target = {
    addEventListener: (name: string, listener: () => void) => listeners.set(name, listener),
    removeEventListener: (name: string) => listeners.delete(name),
  };
  const { ClientDate } = load("components/providers/ClientDate.tsx", {
    react: {
      useRef: (current: unknown) => ({ current }),
      useEffect: (effect: () => (() => void) | undefined) => { const cleanup = effect(); if (cleanup) cleanups.push(cleanup); },
    },
    "next/navigation": { useRouter: () => ({ refresh: () => events.push("refresh") }) },
    "@/lib/date/clientDate": { setClientDateCookie: (date: string) => events.push(`cookie:${date}`) },
    "@/components/providers/SelectedDateProvider": { useSelectedDate: () => ({ syncToday: (date: string) => events.push(`sync:${date}`) }) },
    "@/lib/utils": { getLocalDateString: () => today },
  }, {
    window: target,
    document: { ...target, visibilityState: "visible" },
    setTimeout: (callback: () => void, delay: number) => {
      assert.ok(delay > 0 && delay <= 25 * 60 * 60 * 1000);
      timer = callback;
      return 1;
    },
    clearTimeout: () => { timer = undefined; },
  });
  ClientDate({ serverToday: today });
  assert.deepEqual(events, ["cookie:2026-11-26", "sync:2026-11-26"]);
  today = "2026-11-27";
  timer!();
  assert.deepEqual(events.slice(2), ["cookie:2026-11-27", "sync:2026-11-27", "refresh"]);
  listeners.get("focus")!();
  listeners.get("visibilitychange")!();
  assert.equal(events.filter((event) => event === "refresh").length, 1);
  cleanups.forEach((cleanup) => cleanup());
  assert.equal(timer, undefined);
  assert.equal(listeners.size, 0);
});

function elements(node: React.ReactNode): React.ReactElement<Record<string, unknown>>[] {
  if (!React.isValidElement<Record<string, unknown>>(node)) return [];
  return [node, ...React.Children.toArray(node.props.children as React.ReactNode).flatMap(elements)];
}

for (const url of ["/meals", "/meals?date=2026-11-25", "/meals?from=2026-11-01&to=2026-11-26", "/meals/history", "/meals#details"]) {
  test(`active tab suppresses only the exact destination: ${url}`, () => {
    const location = new URL(url, "https://neofax.test");
    const { BottomNav } = load("components/layout/BottomNav.tsx", {
      react: { ...React, useMemo: (fn: () => unknown) => fn(), useState: () => [false, () => {}] },
      "next/link": { default: "a" },
      "next/navigation": { usePathname: () => location.pathname },
      "motion/react": { motion: { span: "span", div: "div", button: "button" }, useReducedMotion: () => true, AnimatePresence: "span" },
      "@/lib/utils": { cn: (...values: string[]) => values.join(" ") },
      "@/lib/ease": {},
      "@/components/meals/AddOptionsSheet": { AddOptionsSheet: () => null },
      "@/components/providers/LocaleProvider": { useLocale: () => ({ t: (key: string) => key }) },
    }, { window: { location } });
    const tab = elements(BottomNav()).find((element) => element.props.href === "/meals")!;
    let prevented = false;
    (tab.props.onNavigate as (event: { preventDefault: () => void }) => void)({ preventDefault: () => { prevented = true; } });
    assert.equal(prevented, url === "/meals");
    assert.equal(tab.props["aria-current"], "page");
  });
}
