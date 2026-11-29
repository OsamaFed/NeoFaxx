"use client";

import { useActionState, useEffect, useState } from "react";
import { saveGoals, type Goals, type GoalsActionState } from "@/actions/goals";
import { GoalsCalculator } from "@/components/goals/GoalsCalculator";
import { useLocale } from "@/components/providers/LocaleProvider";
import { toast } from "@/components/ui/toast";
import { NumericInput, type NumericValue } from "@/components/ui/NumericInput";
import { MAX_CALORIES } from "@/lib/limits";
import { goalsOverLimit, validateGoals } from "@/lib/validation/goalsValidation";
import { translateServerError } from "@/lib/i18n/serverErrors";
import { Button } from "@/components/ui/button";
import { AuthLoader } from "@/components/auth/AuthLoader";
import { Label } from "@/components/ui/label";
import { MacroEditor } from "@/components/onboarding/MacroEditor";
import {
  DEFAULT_MACRO_PERCENTAGES,
  gramsFor,
  percentFromGramsFor,
  toNumber,
  type MacroPercentages,
} from "@/lib/nutrition/macros";

export function GoalsForm({ goals }: { goals: Goals | null }) {
  const { t, locale } = useLocale();
  const [state, formAction, pending] = useActionState<GoalsActionState, FormData>(saveGoals, {});
  const [calories, setCalories] = useState<NumericValue>(goals?.calories ?? "");
  const [percentages, setPercentages] = useState<MacroPercentages>(() => {
    if (goals && goals.calories > 0) {
      return percentFromGramsFor(goals.calories, {
        protein: goals.protein,
        carbs: goals.carbs,
        fat: goals.fat,
      });
    }
    return DEFAULT_MACRO_PERCENTAGES;
  });
  const [attempted, setAttempted] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);

  const caloriesNum = toNumber(calories);
  const grams = gramsFor(caloriesNum, percentages);

  const overLimitFields = goalsOverLimit({
    calories,
    protein: grams.protein,
    carbs: grams.carbs,
    fat: grams.fat,
  });

  const values = {
    calories: caloriesNum,
    protein: grams.protein,
    carbs: grams.carbs,
    fat: grams.fat,
  };
  const fixMessage = attempted ? validateGoals(values, t) : null;

  useEffect(() => {
    if (state.success && !validateGoals(values, t)) {
      toast.success(t("goalsSaved"), { id: "goals-saved" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        variant="outline"
        className="w-full"
        disabled={pending}
        aria-expanded={showCalculator}
        onClick={() => setShowCalculator((open) => !open)}
      >
        {t("calculateMyGoals")}
      </Button>

      {showCalculator && (
        <div className="flex flex-col gap-3 rounded-lg border border-border p-3">
          <p className="text-sm font-medium">{t("calculatorTargetsTitle")}</p>
          <p className="text-xs text-muted-foreground">{t("goalsCalculatorDescription")}</p>
          <GoalsCalculator
            onApply={({ calories: nextCalories, percentages: nextPercentages }) => {
              setCalories(nextCalories);
              setPercentages(nextPercentages);
              setAttempted(false);
              setShowCalculator(false);
            }}
          />
        </div>
      )}

      <form
        action={formAction}
        aria-busy={pending}
        inert={pending}
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          if (overLimitFields) {
            e.preventDefault();
            return;
          }
          const fix = validateGoals(values, t);
          setAttempted(true);
          if (fix) e.preventDefault();
        }}
      >
        <div className="flex flex-col gap-2">
          <Label htmlFor="calories">{t("targetCalories")}</Label>
          <NumericInput
            id="calories"
            name="calories"
            value={calories}
            onChange={setCalories}
            required
            max={MAX_CALORIES}
          />
        </div>

        <MacroEditor
          calories={caloriesNum}
          percentages={percentages}
          onApply={setPercentages}
        />

        <input type="hidden" name="protein" value={grams.protein} readOnly />
        <input type="hidden" name="carbs" value={grams.carbs} readOnly />
        <input type="hidden" name="fat" value={grams.fat} readOnly />

        <Button disabled={pending} type="submit" className="w-full">
          {pending ? t("saving") : t("saveGoals")}
        </Button>
        {fixMessage && <p className="text-sm text-destructive">{fixMessage}</p>}
        {state.message && !fixMessage && <p className="text-sm text-destructive">{translateServerError(locale, state.message)}</p>}
      </form>
      {pending && <AuthLoader label={t("saving")} />}
    </div>
  );
}
