"use client";

import { Fragment, useMemo, useState } from "react";
import { CheckIcon, ChevronLeft, ChevronRight, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { NumericInput, type NumericValue } from "@/components/ui/NumericInput";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { WheelPicker, WheelPickerWrapper, type WheelPickerOption } from "@/components/ui/wheel-picker";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localizeDigits } from "@/lib/i18n/dictionary";
import { exceedsMax, MAX_MACRO_GRAMS } from "@/lib/limits";
import { macroFixMessage } from "@/lib/nutrition/macroMatch";
import {
  MACRO_KEYS,
  gramsFor,
  percentFromGrams,
  percentFromGramsFor,
  percentTotal,
  toNumber,
  type MacroKey,
  type MacroPercentages,
} from "@/lib/nutrition/macros";
import { cn } from "@/lib/utils";

type Mode = "pct" | "grams";

const PCT_STEP = 5;

/** Wheels are fixed to multiples of 5; the draft keeps whatever it was given. */
function toStep(pct: number): number {
  return Math.min(100, Math.max(0, Math.round(pct / PCT_STEP) * PCT_STEP));
}

const WHEEL_OPTIONS = Array.from({ length: 100 / PCT_STEP + 1 }, (_, index) => ({
  value: index * PCT_STEP,
  textValue: String(index * PCT_STEP),
}));

function gramsState(calories: number, pct: MacroPercentages): Record<MacroKey, NumericValue> {
  const grams = gramsFor(calories, pct);
  return { protein: grams.protein, carbs: grams.carbs, fat: grams.fat };
}

export function MacroEditor({
  calories,
  percentages,
  onApply,
}: {
  calories: number;
  percentages: MacroPercentages;
  onApply: (next: MacroPercentages) => void;
}) {
  const { t, locale } = useLocale();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>("pct");
  const [draftPct, setDraftPct] = useState<MacroPercentages>(percentages);
  const [draftGrams, setDraftGrams] = useState<Record<MacroKey, NumericValue>>(() =>
    gramsState(calories, percentages)
  );

  const options = useMemo<WheelPickerOption<number>[]>(
    () =>
      WHEEL_OPTIONS.map((option) => ({
        ...option,
        label: localizeDigits(option.value, locale),
      })),
    [locale]
  );

  const summaryGrams = gramsFor(calories, percentages);

  const activeGrams: Record<MacroKey, number> =
    mode === "pct"
      ? gramsFor(calories, draftPct)
      : {
          protein: toNumber(draftGrams.protein),
          carbs: toNumber(draftGrams.carbs),
          fat: toNumber(draftGrams.fat),
        };

  const canApply =
    macroFixMessage(
      {
        calories,
        protein: activeGrams.protein,
        carbs: activeGrams.carbs,
        fat: activeGrams.fat,
      },
      t
    ) === null && MACRO_KEYS.every((key) => !exceedsMax(activeGrams[key], MAX_MACRO_GRAMS));

  // Display only — a goal inside the API's tolerance can still read under 100,
  // and that is allowed to look wrong while staying applicable.
  const totalPercent =
    mode === "pct"
      ? percentTotal(draftPct)
      : MACRO_KEYS.reduce(
          (sum, key) => sum + percentFromGrams(calories, activeGrams[key], key),
          0
        );
  const totalOff = Math.abs(totalPercent - 100) >= 0.05;

  function handleOpen() {
    setDraftPct({ ...percentages });
    setDraftGrams(gramsState(calories, percentages));
    setMode("pct");
    setOpen(true);
  }

  function handleMode(next: Mode) {
    if (next === mode) return;
    if (next === "grams") {
      setDraftGrams({ ...activeGrams });
    } else if (calories > 0) {
      // Grams → % keeps the exact values; only the display snaps to 5.
      setDraftPct(percentFromGramsFor(calories, activeGrams));
    }
    setMode(next);
  }

  function handleApply() {
    if (!canApply) return;
    onApply(mode === "pct" ? draftPct : percentFromGramsFor(calories, activeGrams));
    setOpen(false);
  }

  // Horizontal chevrons follow the locale's reading direction.
  const OpenIcon = locale === "ar" ? ChevronLeft : ChevronRight;

  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="text-sm leading-none font-medium select-none">{t("editMacros")}</span>
        <button
          type="button"
          onClick={handleOpen}
          aria-haspopup="dialog"
          disabled={!(calories > 0)}
          className="flex w-full items-center justify-between gap-3 rounded-lg border border-input bg-transparent px-3 py-2 text-start transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-muted disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30"
        >
          <span className="sr-only">{t("editMacros")}</span>
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-xs text-muted-foreground">
              {MACRO_KEYS.map((key, index) => (
                <Fragment key={key}>
                  {index > 0 && (
                    <span aria-hidden="true" className="mx-1.5 text-muted-foreground/70">
                      ·
                    </span>
                  )}
                  <span className="whitespace-nowrap">
                    <span className="font-medium tabular-nums">
                      {localizeDigits(summaryGrams[key], locale)}
                    </span>{" "}
                    {t("gramUnit")} {t(key)}
                  </span>
                </Fragment>
              ))}
            </span>
          </span>
          <OpenIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </button>
      </div>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" showCloseButton={false} className="gap-0 bg-card">
          <SheetTitle className="sr-only">{t("macroEditorTitle")}</SheetTitle>

          <div className="flex items-center gap-2 px-3 pt-3">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t("discardChanges")}
              onClick={() => setOpen(false)}
            >
              <XIcon />
            </Button>

            <div className="flex flex-1 justify-center">
              <div
                role="group"
                aria-label={t("macroEditorTitle")}
                className="flex w-full max-w-56 rounded-full bg-muted p-1"
              >
                {(["pct", "grams"] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={mode === option}
                    onClick={() => handleMode(option)}
                    className={cn(
                      "flex-1 rounded-full px-3 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
                      mode === option
                        ? "bg-background text-foreground shadow-sm"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {option === "pct" ? "%" : t("gramsMode")}
                  </button>
                ))}
              </div>
            </div>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={t("applyChanges")}
              onClick={handleApply}
              disabled={!canApply}
            >
              <CheckIcon />
            </Button>
          </div>

          {/*
            The wheels are pinned ltr (their geometry and the digits are
            positional, not linguistic) so the column headers sit above them in
            the same order in both locales. Only the text runs follow locale.
          */}
          <div dir="ltr" className="flex flex-col gap-4 px-4 pt-4">
            <div className="grid grid-cols-3 gap-2 text-center">
              {MACRO_KEYS.map((key) =>
                mode === "grams" ? (
                  <label
                    key={key}
                    htmlFor={`macro-${key}`}
                    className="text-sm font-semibold"
                  >
                    {t(key)}
                  </label>
                ) : (
                  <p key={key} className="text-sm font-semibold">
                    {t(key)}
                    <span
                      dir={locale === "ar" ? "rtl" : undefined}
                      className="mt-1 block text-xs font-normal text-muted-foreground tabular-nums"
                    >
                      {localizeDigits(activeGrams[key].toFixed(1), locale)} {t("gramUnit")}
                    </span>
                  </p>
                )
              )}
            </div>

            {mode === "pct" ? (
              <WheelPickerWrapper className="overflow-hidden rounded-2xl border border-border bg-background">
                {MACRO_KEYS.map((key) => (
                  <WheelPicker
                    key={key}
                    options={options}
                    value={toStep(draftPct[key])}
                    onValueChange={(value) =>
                      setDraftPct((previous) => ({ ...previous, [key]: value }))
                    }
                    infinite={false}
                    visibleCount={8}
                    optionItemHeight={40}
                    classNames={{
                      highlightWrapper: cn(
                        "bg-accent",
                        key === "protein" && "rounded-s-2xl",
                        key === "fat" && "rounded-e-2xl",
                        "data-rwp-focused:inset-ring-2 data-rwp-focused:inset-ring-ring"
                      ),
                      highlightItem:
                        "after:content-['%'] after:ms-1 after:text-xs after:text-muted-foreground",
                    }}
                  />
                ))}
              </WheelPickerWrapper>
            ) : (
              <div className="grid grid-cols-3 items-start gap-2">
                {MACRO_KEYS.map((key) => (
                  <div key={key} className="flex flex-col items-center gap-1.5">
                    <NumericInput
                      id={`macro-${key}`}
                      value={draftGrams[key]}
                      onChange={(value) =>
                        setDraftGrams((previous) => ({ ...previous, [key]: value }))
                      }
                      allowDecimal
                      max={MAX_MACRO_GRAMS}
                    />
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {localizeDigits(
                        percentFromGrams(calories, activeGrams[key], key).toFixed(1),
                        locale
                      )}
                      %
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-auto flex items-end justify-between gap-4 border-t border-border px-4 pt-3 pb-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">{t("percentTotal")}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("macroTotalMustEqual100")}
              </p>
            </div>
            <p
              className={cn(
                "text-2xl leading-none font-bold tabular-nums",
                totalOff ? "text-destructive" : "text-foreground"
              )}
            >
              {localizeDigits(totalPercent.toFixed(1), locale)}
            </p>
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
