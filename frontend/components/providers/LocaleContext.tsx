"use client";

// Shared locale context and useLocale hook. Both locale providers supply it,
// and client components read it through the stable LocaleProvider facade.

import { createContext, useContext } from "react";
import type { Locale, TranslationKey } from "@/lib/i18n/dictionary";

export type LocaleContextValue = {
  locale: Locale;
  t: (key: TranslationKey, vars?: Record<string, string | number>) => string;
  toggleLocale: () => void;
  isPending: boolean;
};

export const LocaleContext = createContext<LocaleContextValue | null>(null);

export function useLocale(): LocaleContextValue {
  const context = useContext(LocaleContext);
  if (!context) throw new Error("useLocale must be used inside a locale provider");
  return context;
}
