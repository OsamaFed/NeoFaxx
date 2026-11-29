import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { runInNewContext } from "node:vm";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);
type AuthTransitionModule = typeof import("../lib/hooks/use-auth-transition.ts");

function loadAuthTransition(mocks: Record<string, unknown>): AuthTransitionModule {
  const source = readFileSync(new URL("../lib/hooks/use-auth-transition.ts", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  runInNewContext(outputText, { exports, setTimeout, clearTimeout, require: (id: string) => mocks[id] ?? require(id) });
  return exports as AuthTransitionModule;
}

function loadAuthLoader(): { AuthLoader: () => React.ReactElement } {
  const source = readFileSync(new URL("../components/auth/AuthLoader.tsx", import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const exports: { AuthLoader?: () => React.ReactElement } = {};
  const Loader2 = (props: Record<string, unknown>) => React.createElement("svg", props);
  runInNewContext(outputText, {
    exports,
    require: (id: string) => (id === "lucide-react" ? { Loader2 } : require(id)),
  });
  return exports as { AuthLoader: () => React.ReactElement };
}

function renderLogin(state: { success?: boolean; messageKey?: string } | undefined, pending = false, component = "LoginForm") {
  const source = readFileSync(new URL(`../components/auth/${component}.tsx`, import.meta.url), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  });
  const wrappers = (names: string[]) => Object.fromEntries(names.map((name) => [name, "div"]));
  const mocks: Record<string, unknown> = {
    react: { ...React, useActionState: () => [state, "/login", pending], useEffect: () => {} },
    "next/link": { default: "a" },
    "next/navigation": { useRouter: () => ({}) },
    "@/actions/auth": { login: () => {}, register: () => {} },
    "@/lib/onboarding": { clearPendingGoals: () => {}, getPendingGoals: () => null },
    "@/components/auth/GoogleSignInButton": { GoogleSignInButton: () => null },
    "@/components/auth/AuthLoader": loadAuthLoader(),
    "@/components/ui/motion/button": {
      StatefulButton: ({ state, disabled, loadingText, successText, children }: {
        state: string; disabled: boolean; loadingText: string; successText: string; children: React.ReactNode;
      }) => React.createElement("button", { disabled, "data-state": state },
        state === "success" ? successText : state === "loading" ? loadingText : children),
    },
    "@/components/ui/card": wrappers(["Card", "CardContent", "CardDescription", "CardHeader", "CardTitle"]),
    "@/components/ui/field": wrappers(["Field", "FieldError", "FieldGroup", "FieldLabel", "FieldSeparator"]),
    "@/components/ui/input": { Input: "input" },
    "@/components/providers/LocaleProvider": { useLocale: () => ({ t: (key: string) => key }) },
    "@/lib/i18n/serverErrors": { translateServerError: (_locale: unknown, message?: string) => message ?? "somethingWentWrong" },
  };
  mocks["@/lib/hooks/use-auth-transition"] = loadAuthTransition(mocks);
  const exports: { default?: React.ComponentType } = {};
  runInNewContext(outputText, { exports, require: (id: string) => mocks[id] ?? require(id) });
  return renderToStaticMarkup(React.createElement(exports.default!));
}

test("successful login keeps the button in its success state until navigation completes", () => {
  const html = renderLogin({ success: true }, false);
  assert.match(html, /<button disabled="" data-state="success">loginSuccess/);
  assert.match(html, /<form/);
  const overlay = html.slice(html.indexOf('data-slot="auth-loader"'));
  assert.match(overlay, /fixed inset-0/);
  assert.match(overlay, /animate-spin/);
  assert.match(overlay, /loggingIn/);
  assert.doesNotMatch(overlay, /loginSuccess/);
});

test("registration shows loading, then a disabled success button, and permits retry on failure", () => {
  const loading = renderLogin(undefined, true, "RegisterForm");
  assert.match(loading, /<button disabled="" data-state="loading">creatingAccount/);
  assert.match(loading, /inert=""/);
  assert.match(loading, /data-slot="auth-loader"/);
  const loadingOverlay = loading.slice(loading.indexOf('data-slot="auth-loader"'));
  assert.match(loadingOverlay, /fixed inset-0/);
  assert.match(loadingOverlay, /creatingAccount/);
  const success = renderLogin({ success: true }, false, "RegisterForm");
  assert.match(success, /<button disabled="" data-state="success">registrationSuccess/);
  const successOverlay = success.slice(success.indexOf('data-slot="auth-loader"'));
  assert.match(successOverlay, /animate-spin/);
  assert.match(successOverlay, /creatingAccount/);
  assert.doesNotMatch(successOverlay, /registrationSuccess/);
  const failure = renderLogin({ messageKey: "registrationFailed" }, false, "RegisterForm");
  assert.match(failure, /registrationFailed/);
  assert.doesNotMatch(failure, /disabled|inert|data-slot="auth-loader"/);
});

test("submitting credentials shows progress inside the disabled button", () => {
  const html = renderLogin(undefined, true);
  assert.match(html, /<button disabled="" data-state="loading">loggingIn/);
  assert.match(html, /data-slot="auth-loader"/);
  assert.match(html.slice(html.indexOf('data-slot="auth-loader"')), /loggingIn/);
});

test("auth loader is a full-viewport decorative overlay with a spinner", () => {
  const { AuthLoader } = loadAuthLoader();
  const html = renderToStaticMarkup(React.createElement(AuthLoader));
  assert.match(html, /data-slot="auth-loader"/);
  assert.match(html, /aria-hidden="true"/);
  assert.doesNotMatch(html, /role="status"|aria-live|<p[ >]/);
  assert.match(html, /fixed inset-0/);
  assert.match(html, /z-\[200\]/);
  assert.match(html, /animate-spin/);
  assert.match(html, /motion-reduce:animate-none/);

  const labelled = renderToStaticMarkup(React.createElement(AuthLoader, { label: "loggingIn" }));
  assert.match(labelled, /<p[^>]*>loggingIn<\/p>/);
});

for (const result of [{ success: true, isNewUser: true }, { success: true, isNewUser: false }, { success: false, isNewUser: false }]) {
  test(`Google success=${result.success}, new=${result.isNewUser} selects the destination and retains busy state only on success`, async () => {
    const changes: boolean[] = [];
    const stateUpdates: unknown[] = [];
    let handleCredential: (response: { credential: string }) => Promise<void>;
    const source = readFileSync(new URL("../components/auth/GoogleSignInButton.tsx", import.meta.url), "utf8");
    const { outputText } = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
    });
    const mocks: Record<string, unknown> = {
      react: {
        ...React,
        useRef: (current: unknown) => ({ current }),
        useState: (value: unknown) => [value, (next: unknown) => stateUpdates.push(next)],
        useEffect: () => {},
        useCallback: (callback: typeof handleCredential) => { handleCredential = callback; return callback; },
      },
      "next/navigation": { useRouter: () => ({ push: () => {}, refresh: () => {} }) },
      "@/actions/auth": { signInWithGoogle: async () => {
        assert.deepEqual(changes, [true], "loading starts before awaiting the login response");
        return result;
      } },
      "@/components/ui/motion/button": { StatefulButton: "button" },
      "@/components/ui/button": { Button: "button" },
      "@/components/ui/input": { Input: "input" },
      "@/components/ui/label": { Label: "label" },
      "@/components/providers/LocaleProvider": { useLocale: () => ({ t: (key: string) => key }) },
    "@/lib/i18n/serverErrors": { translateServerError: (_locale: unknown, message?: string) => message ?? "somethingWentWrong" },
      "@/lib/onboarding": { clearPendingGoals: () => {} },
    };
    mocks["@/lib/hooks/use-auth-transition"] = loadAuthTransition(mocks);
    const exports: { GoogleSignInButton?: (props: { onPendingChange: (pending: boolean) => void }) => unknown } = {};
    runInNewContext(outputText, { exports, setTimeout, process: { env: {} }, require: (id: string) => mocks[id] ?? require(id) });
    exports.GoogleSignInButton!({ onPendingChange: (pending) => changes.push(pending) });
    await handleCredential!({ credential: "test-token" });
    assert.deepEqual(changes, result.success ? [true] : [true, false]);
    assert.deepEqual(stateUpdates.filter((value) => typeof value === "string"),
      result.success ? [result.isNewUser ? "/onboarding/experience" : "/dashboard"] : ["somethingWentWrong"]);
  });
}

for (const destination of ["/dashboard", "/onboarding/experience"]) {
  test(`shared auth transition displays success before navigating to ${destination}`, (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const events: string[] = [];
    let effect: () => (() => void) | undefined = () => undefined;
    const { useAuthTransition } = loadAuthTransition({
      react: { useEffect: (callback: typeof effect) => { effect = callback; } },
      "next/navigation": { useRouter: () => ({ push: (href: string) => events.push(href), refresh: () => events.push("refresh") }) },
    });
    const state = useAuthTransition({ pending: false, destination, onSuccess: () => events.push("clearGoals") });
    assert.equal(state.buttonState, "success");
    assert.equal(state.isBusy, true);
    effect();
    t.mock.timers.tick(599);
    assert.deepEqual(events, ["clearGoals"]);
    t.mock.timers.tick(1);
    assert.deepEqual(events, ["clearGoals", destination, "refresh"]);
  });
}

test("shared auth transition cancels navigation on unmount and never navigates on failure", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  let effect: () => (() => void) | undefined = () => undefined;
  const { useAuthTransition } = loadAuthTransition({
    react: { useEffect: (callback: typeof effect) => { effect = callback; } },
    "next/navigation": { useRouter: () => ({ push: () => assert.fail("unexpected navigation"), refresh: () => assert.fail("unexpected refresh") }) },
  });
  useAuthTransition({ pending: false, destination: "/dashboard" });
  const cleanup = effect();
  assert.equal(typeof cleanup, "function");
  cleanup!();
  t.mock.timers.tick(1000);
  const state = useAuthTransition({ pending: false, destination: null, onSuccess: () => assert.fail("unexpected success") });
  assert.equal(state.buttonState, "idle");
  assert.equal(state.isBusy, false);
  effect();
  t.mock.timers.tick(1000);
});

test("failed login shows the error and allows another attempt", () => {
  const html = renderLogin({ messageKey: "sessionVerifyFailed" });
  assert.match(html, /<form/);
  assert.match(html, /sessionVerifyFailed/);
  assert.doesNotMatch(html, /data-slot="auth-loader"|disabled/);
});
