"use client";

// Route-aware shell: the landing page keeps the light static locale provider and
// public top bar; every other route lazy-loads the full app shell.

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { PublicTopBar } from "@/components/layout/PublicTopBar";
import { StaticLocaleProvider } from "@/components/providers/StaticLocaleProvider";
import type { Locale } from "@/lib/i18n/dictionary";

// Loaded only once the user leaves the landing page. Keeping this out of the
// landing shell avoids hydrating the full dictionary, toaster and insights
// stack during the Lighthouse-measured first paint.
const FullAppShell = dynamic(
  () => import("@/components/providers/FullAppShell").then((mod) => mod.FullAppShell),
);

export function AppShell({
  locale,
  isLoggedIn,
  children,
}: {
  locale: Locale;
  isLoggedIn: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();

  if (pathname === "/") {
    return (
      <StaticLocaleProvider key={locale} locale={locale}>
        <PublicTopBar isLoggedIn={isLoggedIn} />
        {children}
      </StaticLocaleProvider>
    );
  }

  return (
    <FullAppShell locale={locale} isLoggedIn={isLoggedIn}>
      {children}
    </FullAppShell>
  );
}
