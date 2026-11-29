"use client";

// Lightweight locale provider for the landing page only: a small built-in copy
// set keeps the full translation dictionary out of the first-paint bundle.

import { useEffect, useState, useTransition } from "react";
import { setLocale } from "@/actions/locale";
import { LocaleContext, type LocaleContextValue } from "@/components/providers/LocaleContext";
import type { Locale, TranslationKey } from "@/lib/i18n/dictionary";

// Only the strings client components can need while the landing shell is
// mounted, including its error/not-found fallbacks. The page copy itself is
// server-rendered from the full dictionary, so shipping that dictionary to
// the browser here would only add parse/hydration work.
const copy: Record<Locale, Partial<Record<TranslationKey, string>>> = {
  en: {
    appName: "NeoFax",
    footerSocials: "Socials",
    toggleTheme: "Toggle theme",
    switchLanguage: "Switch to Arabic",
    back: "Back",
    errorTitle: "We couldn't load this page.",
    errorBody:
      "We couldn't reach the server. This is usually a connection problem. Check your connection and try again. Your session is safe: retrying won't sign you out.",
    retryButton: "Try again",
    pageNotFound: "Page not found.",
    backToDashboard: "Back to dashboard",
  },
  ar: {
    appName: "NeoFax",
    footerSocials: "حساباتي",
    toggleTheme: "تغيير المظهر",
    switchLanguage: "التبديل إلى الإنجليزية",
    back: "رجوع",
    errorTitle: "تعذّر تحميل هذه الصفحة.",
    errorBody:
      "لم يُجب الخادم، وعادةً يكون السبب مشكلة في الاتصال. تحقّق من اتصالك ثم حاول مرة أخرى. جلستك آمنة: إعادة المحاولة لن تُخرجك من حسابك.",
    retryButton: "إعادة المحاولة",
    pageNotFound: "الصفحة غير موجودة.",
    backToDashboard: "الرجوع للرئيسية",
  },
};

export function StaticLocaleProvider({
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

  const value: LocaleContextValue = {
    locale: currentLocale,
    t: (key) => copy[currentLocale][key] ?? key,
    toggleLocale,
    isPending,
  };

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}
