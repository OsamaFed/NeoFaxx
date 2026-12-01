"use client";

import { useLocale } from "@/components/providers/LocaleProvider";
import { localizeDigits } from "@/lib/i18n/dictionary";
import type { MealMacros } from "@/lib/nutrition/mealConsistency";

export function RecipeNutrition({ values, compact = false }: { values: MealMacros; compact?: boolean }) {
  const { t, locale } = useLocale();
  return (
    <dl className="grid grid-cols-4 gap-2">
      {(["calories", "protein", "carbs", "fat"] as const).map((key) => (
        <div key={key} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{t(key)}</dt>
          <dd className={`${compact ? "text-sm" : "text-lg"} break-words font-semibold tabular-nums text-foreground`}>
            {localizeDigits(values[key], locale)}
            <span className="ms-1 text-xs font-normal text-muted-foreground">{t(key === "calories" ? "kcalUnit" : "gramUnit")}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
