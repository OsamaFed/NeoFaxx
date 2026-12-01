"use client";

import { useActionState, useEffect, useTransition } from "react";
import { addMeal, type MealActionState } from "@/actions/meals";
import type { MacroValues } from "@/lib/nutrition/calculations";
import { MealForm } from "@/components/meals/MealForm";
import { useLocale } from "@/components/providers/LocaleProvider";
import { toast } from "@/components/ui/toast";
import { translateServerError } from "@/lib/i18n/serverErrors";

type Macros = {
  name?: string;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  servingSize?: number | null;
  micronutrients?: Record<string, number>;
};

export function ScanResultSheet({
  macros,
  warning,
  scanToken,
  onAdded,
  onCancel,
  targetDate,
}: {
  macros: Macros;
  warning?: string;
  scanToken?: string;
  onAdded: () => void;
  onCancel: () => void;
  targetDate: string;
}) {
  const [state, formAction, pending] = useActionState<MealActionState, FormData>(addMeal, {});
  const [isPending, startTransition] = useTransition();
  const { t, locale } = useLocale();

  const baseValues: MacroValues = {
    calories: macros.calories ?? 0,
    protein: macros.protein ?? 0,
    carbs: macros.carbs ?? 0,
    fat: macros.fat ?? 0,
  };

  useEffect(() => {
    if (state?.success) {
      toast.success(t("mealAddedKeepAdding"), { id: "meal-saved" });
      onAdded();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, onAdded]);

  function handleSubmit(formData: FormData) {
    startTransition(() => {
      formAction(formData);
    });
  }

  return (
    <MealForm
      mode="scan"
      initialName={macros.name}
      initialMacros={baseValues}
      initialServingSize={macros.servingSize ?? undefined}
      initialMicronutrients={macros.micronutrients}
      warning={warning}
      scanToken={scanToken}
      error={state?.message ? translateServerError(locale, state.message) : undefined}
      pending={pending || isPending}
      onSubmit={handleSubmit}
      onCancel={onCancel}
      targetDate={targetDate}
    />
  );
}
