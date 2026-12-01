"use client";

import { useState } from "react";
import { ErrorScreen } from "@/components/layout/error-screen";
import type { Locale } from "@/lib/i18n/dictionary";

// This fallback replaces the root layout on any route. Ship only the strings
// it needs instead of the full translation dictionary on every page load.
const copy: Record<Locale, { title: string; body: string; button: string }> = {
  en: {
    title: "We couldn't load this page.",
    body: "We couldn't reach the server. This is usually a connection problem. Check your connection and try again. Your session is safe: retrying won't sign you out.",
    button: "Try again",
  },
  ar: {
    title: "تعذّر تحميل هذه الصفحة.",
    body: "لم يُجب الخادم، وعادةً يكون السبب مشكلة في الاتصال. تحقّق من اتصالك ثم حاول مرة أخرى. جلستك آمنة: إعادة المحاولة لن تُخرجك من حسابك.",
    button: "إعادة المحاولة",
  },
};

export default function GlobalError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  // global-error renders in place of the root layout, so there is no
  // LocaleProvider here — resolve the locale from the cookie directly.
  const [locale] = useState<Locale>(() =>
    typeof document !== "undefined" && document.cookie.includes("locale=ar") ? "ar" : "en"
  );
  return (
    <html lang={locale} dir={locale === "ar" ? "rtl" : "ltr"}>
      <body className="flex min-h-dvh flex-col bg-background">
        <ErrorScreen
          title={copy[locale].title}
          body={copy[locale].body}
          button={copy[locale].button}
          retry={retry}
        />
      </body>
    </html>
  );
}