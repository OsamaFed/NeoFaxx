"use client";

import { motion } from "motion/react";
import { Label } from "@/components/ui/label";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localizeDigits } from "@/lib/i18n/dictionary";
import { MACRO_SPLITS, roundGrams, type MacroSplitId } from "@/lib/nutrition/macroSplits";
import { cn } from "@/lib/utils";

export const selectClassName =
  "w-full rounded-lg border border-input bg-transparent px-2.5 py-1.5 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

export function MacroSplitPicker({
  value,
  onChange,
  calories,
}: {
  value: MacroSplitId;
  onChange: (id: MacroSplitId) => void;
  calories: number;
}) {
  const { t, locale } = useLocale();
  const split = MACRO_SPLITS.find((option) => option.id === value) ?? MACRO_SPLITS[0];
  const preview =
    Number.isFinite(calories) && calories > 0
      ? {
          protein: roundGrams(calories, split.protein, 4),
          carbs: roundGrams(calories, split.carbs, 4),
          fat: roundGrams(calories, split.fat, 9),
        }
      : null;

  return (
    <div className="flex flex-col gap-2">
      <Label>{t("macroSplitTitle")}</Label>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2" role="group" aria-label={t("macroSplitTitle")}>
        {MACRO_SPLITS.map((option) => {
          const selected = option.id === value;
          return (
            <motion.button
              key={option.id}
              type="button"
              onClick={() => onChange(option.id)}
              aria-pressed={selected}
              whileTap={{ scale: 0.96 }}
              className={cn(
                "flex flex-col gap-0.5 rounded-xl border px-3 py-2.5 text-start transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
                selected
                  ? "border-primary bg-primary text-primary-foreground shadow-sm"
                  : "border-border bg-background text-foreground hover:border-primary/60",
              )}
            >
              <span className="text-sm font-medium">{t(option.labelKey)}</span>
              <span
                className={cn(
                  "text-xs",
                  selected ? "text-primary-foreground/80" : "text-muted-foreground",
                )}
              >
                {localizeDigits(Math.round(option.carbs * 100), locale)}% {t("carbs")} ·{" "}
                {localizeDigits(Math.round(option.protein * 100), locale)}% {t("protein")} ·{" "}
                {localizeDigits(Math.round(option.fat * 100), locale)}% {t("fat")}
              </span>
            </motion.button>
          );
        })}
      </div>
      {preview && (
        <motion.p
          key={value}
          initial={{ opacity: 0, y: 3 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.15 }}
          className="text-xs text-muted-foreground"
        >
          {t("splitFills", preview)}
        </motion.p>
      )}
    </div>
  );
}
