"use client";

import { AppTopBar } from "@/components/layout/AppTopBar";
import { FullLocaleProvider } from "@/components/providers/FullLocaleProvider";
import { RouteToaster } from "@/components/providers/RouteToaster";
import { VercelInsights } from "@/components/providers/VercelInsights";
import type { Locale } from "@/lib/i18n/dictionary";

export function FullAppShell({
  locale,
  isLoggedIn,
  children,
}: {
  locale: Locale;
  isLoggedIn: boolean;
  children: React.ReactNode;
}) {
  return (
    <FullLocaleProvider key={locale} locale={locale}>
      <AppTopBar isLoggedIn={isLoggedIn} />
      {children}
      <RouteToaster />
      <VercelInsights />
    </FullLocaleProvider>
  );
}
