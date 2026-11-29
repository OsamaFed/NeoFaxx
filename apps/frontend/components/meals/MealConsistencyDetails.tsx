"use client";

import { useLocale } from "@/components/providers/LocaleProvider";
import { localizeDigits } from "@/lib/i18n/dictionary";
import {
  buildCorrectionSuggestions,
  type MealConsistency,
  type MealMacros,
} from "@/lib/nutrition/mealConsistency";

export function MealConsistencyDetails({
  consistency,
  values,
  variant,
}: {
  consistency: MealConsistency;
  values: MealMacros;
  variant: "compact" | "full";
}) {
  const { t, locale } = useLocale();
  const suggestions = buildCorrectionSuggestions(values);
  const percent = Math.round(consistency.differencePercent * 10) / 10;

  return (
    <>
      <dl className="flex flex-col gap-2 text-sm">
        <div className="flex items-center justify-between gap-3 border-b border-border pb-2">
          <dt className="text-muted-foreground">{t("mismatchEnteredCalories")}</dt>
          <dd className="font-semibold tabular-nums text-foreground">
            {localizeDigits(Math.round(consistency.enteredCalories), locale)} {t("kcalUnit")}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3 border-b border-border pb-2">
          <dt className="text-muted-foreground">{t("mismatchMacroCalories")}</dt>
          <dd className="font-semibold tabular-nums text-foreground">
            {localizeDigits(Math.round(consistency.macroCalories), locale)} {t("kcalUnit")}
          </dd>
        </div>
        <div className="flex items-center justify-between gap-3">
          <dt className="text-muted-foreground">{t("mismatchDifference")}</dt>
          <dd className="font-semibold tabular-nums text-foreground">
            {t("mismatchDifferenceValue", {
              kcal: localizeDigits(Math.round(consistency.differenceKcal), locale),
              percent: localizeDigits(percent, locale),
            })}
          </dd>
        </div>
      </dl>

      {(variant === "full" || suggestions.length > 0) && (
        <div className="flex flex-col gap-2 rounded-xl border border-border bg-muted/40 p-3">
          <p className="text-sm font-medium text-foreground">{t("mismatchSuggestionsTitle")}</p>
          {suggestions.length > 0 ? (
            <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
              {suggestions.map((suggestion) => (
                <li key={suggestion.field} className="tabular-nums">
                  {t("mismatchSuggestionLine", {
                    macro: t(suggestion.field),
                    grams: localizeDigits(suggestion.grams, locale),
                  })}
                </li>
              ))}
            </ul>
          ) : null}
          <p className="text-xs text-muted-foreground">{t("mismatchSuggestionsNote")}</p>
          {variant === "full" ? (
            <p className="text-xs text-muted-foreground">{t("mismatchAdjustCalories")}</p>
          ) : null}
        </div>
      )}
    </>
  );
}
