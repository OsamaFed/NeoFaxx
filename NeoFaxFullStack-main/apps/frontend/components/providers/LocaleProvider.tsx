"use client";

// Keep this module as the stable import path for components and tests that
// only need the locale hook. The full dictionary-backed provider is loaded by
// FullAppShell; the landing page uses the smaller StaticLocaleProvider.
export { useLocale } from "@/components/providers/LocaleContext";
