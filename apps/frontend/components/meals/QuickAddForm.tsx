"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumericInput, type NumericValue } from "@/components/ui/NumericInput";
import { exceedsMax, MAX_CALORIES, MAX_MACRO_GRAMS } from "@/lib/limits";
import { MealMismatchDialog } from "@/components/meals/MealMismatchDialog";
import { useMealConsistencyGate } from "@/lib/hooks/useMealConsistencyGate";
import { useLocale } from "@/components/providers/LocaleProvider";

export function QuickAddForm({
  error,
  pending = false,
  onSubmit,
  onCancel,
  targetDate,
}: {
  error?: string;
  pending?: boolean;
  onSubmit: (formData: FormData) => void;
  onCancel: () => void;
  targetDate: string;
}) {
  const [name, setName] = useState("");
  const [calories, setCalories] = useState<NumericValue>("");
  const [protein, setProtein] = useState<NumericValue>("");
  const [carbs, setCarbs] = useState<NumericValue>("");
  const [fat, setFat] = useState<NumericValue>("");
  const { t } = useLocale();

  const localDate = targetDate;

  const overLimit =
    exceedsMax(calories, MAX_CALORIES) ||
    exceedsMax(protein, MAX_MACRO_GRAMS) ||
    exceedsMax(carbs, MAX_MACRO_GRAMS) ||
    exceedsMax(fat, MAX_MACRO_GRAMS);

  const gate = useMealConsistencyGate();

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (overLimit) return;
    const formData = new FormData(e.currentTarget);
    const values = {
      calories: Number(calories) || 0,
      protein: Number(protein) || 0,
      carbs: Number(carbs) || 0,
      fat: Number(fat) || 0,
    };
    if (gate.check(formData, values)) onSubmit(formData);
  }

  function handleSaveAnyway() {
    const confirmed = gate.claimConfirmation();
    if (confirmed) onSubmit(confirmed);
  }
  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="date" value={localDate} readOnly />

      <div className="flex flex-col gap-2">
        <Label htmlFor="quick-name">{t("mealName")}</Label>
        <Input id="quick-name" name="name" value={name} onChange={(e) => setName(e.target.value)} required />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="quick-calories">{t("calories")}</Label>
        <NumericInput
          id="quick-calories"
          name="calories"
          value={calories}
          onChange={setCalories}
          required
          max={MAX_CALORIES}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="quick-protein">{t("proteinG")}</Label>
        <NumericInput id="quick-protein" name="protein" value={protein} onChange={setProtein} allowDecimal max={MAX_MACRO_GRAMS} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="quick-carbs">{t("carbsG")}</Label>
        <NumericInput id="quick-carbs" name="carbs" value={carbs} onChange={setCarbs} allowDecimal max={MAX_MACRO_GRAMS} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="quick-fat">{t("fatG")}</Label>
        <NumericInput id="quick-fat" name="fat" value={fat} onChange={setFat} allowDecimal max={MAX_MACRO_GRAMS} />
      </div>

      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? t("adding") : t("addMealBtn")}
        </Button>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t("cancel")}
        </Button>
      </div>

      {error && <p className="text-sm text-destructive">{error}</p>}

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
