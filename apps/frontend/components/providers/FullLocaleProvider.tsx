"use client";

// Full dictionary-backed locale context for app routes. Used by FullAppShell;
// owns the language toggle, persists the choice and syncs <html> lang/dir.

import { useEffect, useState, useTransition } from "react";
import { t as translate, type Locale } from "@/lib/i18n/dictionary";
import { setLocale } from "@/actions/locale";
import { LocaleContext } from "@/components/providers/LocaleContext";

export function FullLocaleProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  const [currentLocale, setCurrentLocale] = useState<Locale>(locale);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    document.documentElement.lang = currentLocale;
    document.documentElement.dir = currentLocale === "ar" ? "rtl" : "ltr";
  }, [currentLocale]);

  function toggleLocale() {
    const next: Locale = currentLocale === "en" ? "ar" : "en";
    setCurrentLocale(next);
    startTransition(() => {
      void setLocale(next);
    });
  }

  return (
    <LocaleContext.Provider
      value={{
        locale: currentLocale,
        t: (key, vars) => translate(currentLocale, key, vars),
        toggleLocale,
        isPending,
      }}
    >
      {children}
    </LocaleContext.Provider>
  );
}
