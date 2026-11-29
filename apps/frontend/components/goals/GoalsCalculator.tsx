"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { calculateCalories } from "@/actions/auth";
import { MacroSplitPicker, selectClassName } from "@/components/goals/MacroSplitPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumericInput, type NumericValue } from "@/components/ui/NumericInput";
import { useLocale } from "@/components/providers/LocaleProvider";
import { goalsOverLimit } from "@/lib/validation/goalsValidation";
import { localizeDigits, type TranslationKey } from "@/lib/i18n/dictionary";
import { translateServerError } from "@/lib/i18n/serverErrors";
import { MAX_CALORIES } from "@/lib/limits";
import { gramsFor, type MacroPercentages } from "@/lib/nutrition/macros";
import { MACRO_SPLITS, splitToPercentages, type MacroSplitId } from "@/lib/nutrition/macroSplits";

type State = {
  result?: { bmr: number; tdee: number };
  message?: string;
  messageKey?: TranslationKey;
};

export type CalculatedGoals = { calories: number; percentages: MacroPercentages };

// Apply to the goals form without saving; that form owns submission.
export function GoalsCalculator({ onApply }: { onApply: (values: CalculatedGoals) => void }) {
  const { t, locale } = useLocale();
  const [calculation, calculateAction, calculating] = useActionState<State, FormData>(
    calculateCalories,
    {},
  );
  const calculated = calculation.result;
  const [weightKg, setWeightKg] = useState("");
  const [heightCm, setHeightCm] = useState("");
  const [age, setAge] = useState("");
  const [gender, setGender] = useState("male");
  const [activityLevel, setActivityLevel] = useState("moderate");
  const [splitId, setSplitId] = useState<MacroSplitId>("balanced");
  const [caloriesValue, setCaloriesValue] = useState<NumericValue>(calculated?.tdee ?? "");
  const lastAppliedTdee = useRef<number | null>(calculated?.tdee ?? null);

  useEffect(() => {
    if (!calculated || calculated.tdee === lastAppliedTdee.current) return;
    lastAppliedTdee.current = calculated.tdee;
    setCaloriesValue(calculated.tdee);
  }, [calculated]);

  const split = MACRO_SPLITS.find((option) => option.id === splitId) ?? MACRO_SPLITS[0];
  const percentages = splitToPercentages(split);
  const calories = Number(caloriesValue);
  const grams = gramsFor(calories, percentages);
  const overLimit = goalsOverLimit({
    calories: caloriesValue,
    protein: grams.protein,
    carbs: grams.carbs,
    fat: grams.fat,
  });
  const canApply = Boolean(calculated) && calories > 0 && !overLimit;
  const calculationError = calculation.messageKey
    ? t(calculation.messageKey)
    : calculation.message
      ? translateServerError(locale, calculation.message)
      : undefined;

  return (
    <div className="flex flex-col gap-5">
      <form action={calculateAction} className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-4">
          <div className="flex flex-col gap-2">
            <Label htmlFor="calcWeightKg">{t("weight")}</Label>
            <Input
              id="calcWeightKg"
              name="weightKg"
              type="number"
              min="1"
              step="0.1"
              required
              value={weightKg}
              onChange={(event) => setWeightKg(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="calcHeightCm">{t("height")}</Label>
            <Input
              id="calcHeightCm"
              name="heightCm"
              type="number"
              min="1"
              step="0.1"
              required
              value={heightCm}
              onChange={(event) => setHeightCm(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="calcAge">{t("age")}</Label>
            <Input
              id="calcAge"
              name="age"
              type="number"
              min="1"
              required
              value={age}
              onChange={(event) => setAge(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="calcGender">{t("gender")}</Label>
            <select
              id="calcGender"
              name="gender"
              value={gender}
              onChange={(event) => setGender(event.target.value)}
              className={selectClassName}
            >
              <option value="male">{t("male")}</option>
              <option value="female">{t("female")}</option>
            </select>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="calcActivityLevel">{t("activityLevel")}</Label>
          <select
            id="calcActivityLevel"
            name="activityLevel"
            value={activityLevel}
            onChange={(event) => setActivityLevel(event.target.value)}
            className={selectClassName}
          >
            <option value="sedentary">{t("sedentary")}</option>
            <option value="light">{t("light")}</option>
            <option value="moderate">{t("moderate")}</option>
            <option value="active">{t("active")}</option>
          </select>
        </div>
        <Button disabled={calculating} type="submit" className="w-full">
          {calculating ? t("calculating") : t("calculate")}
        </Button>
        {calculationError && <p className="text-sm text-destructive">{calculationError}</p>}
      </form>

      {calculated && (
        <div className="flex flex-col gap-4 border-t border-border pt-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-md border border-border bg-background p-3">
              <p className="text-xs text-muted-foreground">{t("bmrShort")}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {localizeDigits(calculated.bmr, locale)}{" "}
                <span className="text-xs font-normal text-muted-foreground">{t("kcalUnit")}</span>
              </p>
            </div>
            <div className="rounded-md border border-border bg-background p-3">
              <p className="text-xs text-muted-foreground">{t("tdeeShort")}</p>
              <p className="mt-1 text-lg font-semibold tabular-nums">
                {localizeDigits(calculated.tdee, locale)}{" "}
                <span className="text-xs font-normal text-muted-foreground">{t("kcalUnit")}</span>
              </p>
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="calculatedGoalCalories">{t("recommendedIntake")}</Label>
            <NumericInput
              id="calculatedGoalCalories"
              name="calculatedGoalCalories"
              value={caloriesValue}
              onChange={setCaloriesValue}
              required
              max={MAX_CALORIES}
            />
          </div>

          <MacroSplitPicker value={splitId} onChange={setSplitId} calories={calories} />

          <Button
            type="button"
            className="w-full"
            disabled={!canApply}
            onClick={() => {
              if (!canApply) return;
              onApply({ calories, percentages });
            }}
          >
            {t("useCalculatedGoals")}
          </Button>
        </div>
      )}
    </div>
  );
}
