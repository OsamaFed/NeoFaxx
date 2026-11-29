"use client";

import { Languages } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";

export function LanguageToggle() {
  const { locale, toggleLocale, isPending, t } = useLocale();

  return (
    <button
      type="button"
      onClick={toggleLocale}
      disabled={isPending}
      aria-label={t("switchLanguage")}
      title={t("switchLanguage")}
      className="flex h-10 items-center gap-1.5 rounded-full border border-border bg-card px-3 text-xs font-medium text-foreground transition-colors active:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <Languages className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      {locale === "en" ? "AR" : "EN"}
    </button>
  );
}
