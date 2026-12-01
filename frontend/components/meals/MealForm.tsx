"use client";

import { useReducer, useState } from "react";
import type { MacroValues } from "@/lib/nutrition/calculations";
import { createServingState, servingReducer, isServingResize, type ServingUnit } from "@/lib/nutrition/mealServing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumericInput, type NumericValue } from "@/components/ui/NumericInput";
import { MICRONUTRIENT_FIELDS } from "@/lib/nutrition/micronutrients";
import { exceedsMax, MAX_CALORIES, MAX_MACRO_GRAMS } from "@/lib/limits";
import { MealMismatchDialog } from "@/components/meals/MealMismatchDialog";
import { useMealConsistencyGate } from "@/lib/hooks/useMealConsistencyGate";
import { useLocale } from "@/components/providers/LocaleProvider";
import { recipeServingReducer, scaleRecipeTotals } from "@/lib/nutrition/recipes";
import { classifyMealConsistency } from "@/lib/nutrition/mealConsistency";

type MealFormProps = {
  mode: "scan" | "manual" | "edit";
  initialName?: string;
  initialMacros?: MacroValues;
  initialServingSize?: number;
  initialServingUnit?: ServingUnit;
  recipeNutrition?: boolean;
  initialMicronutrients?: Record<string, number>;
  warning?: string;
  // Proves a recent scan by this user. Only set for scan-sourced saves with
  // a token; without it the save goes through the typed 2% rule.
  scanToken?: string;
  error?: string;
  pending?: boolean;
  onSubmit: (formData: FormData) => void;
  onCancel: () => void;
};

export type MealFormPropsWithDate = MealFormProps & {
  targetDate: string;
};

function toMicroFieldValues(source?: Record<string, number>): Record<string, NumericValue> {
  const result: Record<string, NumericValue> = {};
  if (!source) return result;
  for (const { key } of MICRONUTRIENT_FIELDS) {
    if (typeof source[key] === "number") result[key] = source[key];
  }
  return result;
}

export function MealForm({
  mode,
  initialName = "",
  initialMacros,
  initialServingSize,
  initialServingUnit,
  recipeNutrition = false,
  initialMicronutrients,
  warning,
  scanToken,
  error,
  pending = false,
  onSubmit,
  onCancel,
  targetDate,
}: MealFormPropsWithDate) {
  const isScanMode = mode === "scan";
  const isEditMode = mode === "edit";
  const { t } = useLocale();

  const localDate = targetDate;

  const [name, setName] = useState(initialName);
  const initialAmount = initialServingSize ?? (isScanMode || isEditMode ? 1 : "");
  const defaultUnit = initialServingUnit ?? ((isScanMode || isEditMode) && initialServingSize == null ? "serving" : "g");
  const [unit, setUnit] = useState<ServingUnit>(defaultUnit);
  const [nutrition, dispatch] = useReducer(recipeNutrition ? recipeServingReducer : servingReducer, undefined, () =>
    createServingState(initialAmount, initialMacros, toMicroFieldValues(initialMicronutrients))
  );
  const { amount: servingGrams, macros: computed, micros } = nutrition;
  const [showDetails, setShowDetails] = useState(false);

  function updateMacro(key: keyof MacroValues, value: NumericValue) {
    dispatch({ type: "macro", key, value });
  }

  function updateMicro(key: string, value: NumericValue) {
    dispatch({ type: "micro", key, value });
  }

  const overLimit =
    exceedsMax(computed.calories, MAX_CALORIES) ||
    exceedsMax(computed.protein, MAX_MACRO_GRAMS) ||
    exceedsMax(computed.carbs, MAX_MACRO_GRAMS) ||
    exceedsMax(computed.fat, MAX_MACRO_GRAMS) ||
    exceedsMax(servingGrams, MAX_MACRO_GRAMS) ||
    MICRONUTRIENT_FIELDS.some(({ key }) => exceedsMax(micros[key] ?? "", MAX_MACRO_GRAMS));
  const invalidServing = servingGrams === "" ? isScanMode || isEditMode : servingGrams <= 0;

  // Typed nutrition changes use the consistency gate. Scan creation and exact
  // resizes of already accepted nutrition are checked separately by the backend.
  const gate = useMealConsistencyGate();
  const skipGate = isScanMode && Boolean(scanToken);

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (overLimit || invalidServing) return;
    const formData = new FormData(e.currentTarget);
    // Collapsed details still belong to the meal and must scale/save with it.
    for (const { key } of MICRONUTRIENT_FIELDS) {
      const value = micros[key];
      if (value !== undefined && value !== "") formData.set(`micro_${key}`, String(value));
    }
    if (skipGate) {
      onSubmit(formData);
      return;
    }
    const values = {
      calories: Number(computed.calories) || 0,
      protein: Number(computed.protein) || 0,
      carbs: Number(computed.carbs) || 0,
      fat: Number(computed.fat) || 0,
    };
    if (recipeNutrition && isEditMode && initialMacros && initialServingSize && initialServingUnit === unit) {
      const expected = scaleRecipeTotals({ ...initialMacros, servings: initialServingSize }, Number(servingGrams));
      if ((["calories", "protein", "carbs", "fat"] as const).every((key) => values[key] === expected[key])) {
        if (classifyMealConsistency(values).status === "blocked") {
          gate.check(formData, values);
          return;
        }
        onSubmit(formData);
        return;
      }
    }
    if (isEditMode && initialMacros && isServingResize({
      ...initialMacros, serving_size: initialServingSize, serving_unit: initialServingUnit,
    }, {
      ...values, serving_size: Number(servingGrams), serving_unit: unit,
    })) {
      onSubmit(formData);
      return;
    }
    if (gate.check(formData, values)) onSubmit(formData);
  }

  function handleSaveAnyway() {
    const confirmed = gate.claimConfirmation();
    if (confirmed) onSubmit(confirmed);
  }

  const formLayout = isScanMode
    ? "flex flex-col gap-3 rounded-2xl border border-border bg-card p-4"
    : "grid gap-4 sm:grid-cols-2";
  const wideField = isScanMode ? "" : "sm:col-span-2";

  return (
    <form onSubmit={handleSubmit} className={formLayout}>
      <input type="hidden" name="date" value={localDate} readOnly />
      {scanToken && (
        <>
          <input type="hidden" name="source" value="scan" readOnly />
          <input type="hidden" name="scanToken" value={scanToken} readOnly />
        </>
      )}

      {warning && <p className="text-sm text-muted-foreground">{warning}</p>}

      <div className={`flex flex-col gap-2 ${wideField}`}>
        <Label htmlFor="meal-name">{isScanMode ? t("name") : t("mealName")}</Label>
        <Input id="meal-name" name="name" value={name} onChange={(e) => setName(e.target.value)} required />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="meal-serving">{isScanMode || isEditMode ? t("servingSize") : t("amount")}</Label>
        <div className="flex gap-2">
          <NumericInput
            id="meal-serving"
            name="serving_size"
            value={servingGrams}
            onChange={(value) => dispatch({ type: "amount", value, rescale: mode !== "manual" })}
            allowDecimal
            required={isScanMode || isEditMode}
            max={MAX_MACRO_GRAMS}
          />
          <select
            value={unit}
            name="serving_unit"
            aria-label={t("servingUnitLabel")}
            onChange={(e) => setUnit(e.target.value as ServingUnit)}
            disabled={isEditMode}
            className="rounded-md border border-input bg-background px-3 text-sm text-foreground"
          >
            <option value="g">{t("gramUnit")}</option>
            <option value="ml">{t("mlUnit")}</option>
            {defaultUnit === "serving" && (
              <option value="serving">{t("servingUnit")}</option>
            )}
          </select>
        </div>
        {isEditMode && <input type="hidden" name="serving_unit" value={unit} />}
        {isEditMode && initialServingSize == null && (
          <p className="text-xs text-muted-foreground">{t("relativeServingHint")}</p>
        )}
        {invalidServing && servingGrams !== "" && (
          <p role="alert" className="text-sm text-destructive">{t("positiveServingRequired")}</p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="meal-calories">{t("calories")}</Label>
        <NumericInput
          id="meal-calories"
          name="calories"
          value={computed.calories}
          onChange={(v) => updateMacro("calories", v)}
          required
          max={MAX_CALORIES}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="meal-protein">{t("proteinG")}</Label>
        <NumericInput
          id="meal-protein"
          name="protein"
          value={computed.protein}
          onChange={(v) => updateMacro("protein", v)}
          allowDecimal
          max={MAX_MACRO_GRAMS}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="meal-carbs">{t("carbsG")}</Label>
        <NumericInput
          id="meal-carbs"
          name="carbs"
          value={computed.carbs}
          onChange={(v) => updateMacro("carbs", v)}
          allowDecimal
          max={MAX_MACRO_GRAMS}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="meal-fat">{t("fatG")}</Label>
        <NumericInput
          id="meal-fat"
          name="fat"
          value={computed.fat}
          onChange={(v) => updateMacro("fat", v)}
          allowDecimal
          max={MAX_MACRO_GRAMS}
        />
      </div>

      <div className={`flex flex-col gap-3 ${wideField}`}>
        <button
          type="button"
          onClick={() => setShowDetails((s) => !s)}
          className="text-start text-sm font-medium text-muted-foreground underline-offset-4 hover:underline"
        >
          {showDetails ? t("hideDetails") : t("addMoreDetails")}
        </button>

        {showDetails && (
          <div className="grid gap-4 sm:grid-cols-2">
            {MICRONUTRIENT_FIELDS.map(({ key }) => (
              <div key={key} className="flex flex-col gap-2">
                <Label htmlFor={`meal-${key}`}>{t(key)}</Label>
                <NumericInput
                  id={`meal-${key}`}
                  name={`micro_${key}`}
                  value={micros[key] ?? ""}
                  onChange={(v) => updateMicro(key, v)}
                  allowDecimal
                  max={MAX_MACRO_GRAMS}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className={`flex gap-2 ${wideField}`}>
        <Button type="submit" disabled={pending || overLimit || invalidServing}>
          {pending ? (isEditMode ? t("saving") : t("adding")) : isEditMode ? t("save") : t("addMealBtn")}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>

      {error && <p className={`text-sm text-destructive ${wideField}`}>{error}</p>}

      <MealMismatchDialog
        consistency={gate.pending?.consistency ?? null}
        values={gate.pending?.values ?? null}
        open={gate.pending !== null}
        onOpenChange={(open) => { if (!open) gate.reset(); }}
        onEditValues={gate.reset}
        onSaveAnyway={handleSaveAnyway}
        pending={pending}
      />
    </form>
  );
}
