"use client";

import { useState, useTransition } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { deleteMeal, updateMeal, type Meal, type MealActionState } from "@/actions/meals";
import { MealForm } from "@/components/meals/MealForm";
import { MealMismatchDialog } from "@/components/meals/MealMismatchDialog";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localizeDigits } from "@/lib/i18n/dictionary";
import { formatDetailedDate, formatMealTime } from "@/lib/utils";
import { normalizeMealValues } from "@/lib/nutrition/mealConsistency";
import { recipeErrorKey } from "@/lib/nutrition/recipes";
import { translateServerError } from "@/lib/i18n/serverErrors";

export function MealDetailDrawer({
  meal,
  open,
  onOpenChange,
}: {
  meal: Meal | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  // A refusal the backend sent back for an edit (warning without confirmation,
  // or blocked). The form's own gate normally catches these first; this is the
  // path for a client that skipped it or a value that changed under it.
  const [refusal, setRefusal] = useState<{ state: MealActionState; formData: FormData } | null>(null);
  const { t, locale } = useLocale();

  if (!meal) return null;

  const mealId = meal.id;
  const hasIngredients = Boolean(meal.ingredients?.length);

  function resetDrawerState() {
    setConfirmDelete(false);
    setIsEditing(false);
    setError(null);
    setRefusal(null);
  }

  function closeDrawer() {
    resetDrawerState();
    onOpenChange(false);
  }

  function handleUpdate(formData: FormData) {
    setError(null);
    startTransition(async () => {
      const result = await updateMeal(mealId, formData);
      if (result.success) {
        toast.success(t("mealUpdated"), { id: "meal-updated" });
        closeDrawer();
      } else if (result.code && result.details) {
        setRefusal({ state: result, formData });
      } else {
        setError(hasIngredients && result.code ? t(recipeErrorKey(result.code)) : translateServerError(locale, result.message, "unableToUpdateMeal"));
      }
    });
  }

  function handleDelete() {
    setError(null);
    startTransition(async () => {
      const result = await deleteMeal(mealId);
      if (result.success) {
        toast.success(t("mealDeleted"), { id: "meal-deleted" });
        closeDrawer();
      } else {
        setError(translateServerError(locale, result.message, "unableToDeleteMeal"));
      }
    });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) resetDrawerState();
      }}
    >
      <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto bg-card border-border">
        <SheetHeader>
          <SheetTitle className="text-foreground">{meal.name}</SheetTitle>
        </SheetHeader>

        {isEditing ? (
          <div className="px-4">
            {meal.ingredients?.length ? <p className="mb-3 text-xs text-muted-foreground">{t("recipeEditDetaches")}</p> : null}
            <MealForm
              key={meal.id}
              mode="edit"
              targetDate={meal.date}
              initialName={meal.name}
              initialServingSize={meal.serving_size == null ? undefined : Number(meal.serving_size)}
              initialServingUnit={meal.serving_unit ?? undefined}
              recipeNutrition={Boolean(meal.ingredients?.length)}
              initialMacros={{
                calories: Number(meal.calories),
                protein: Number(meal.protein),
                carbs: Number(meal.carbs),
                fat: Number(meal.fat),
              }}
              initialMicronutrients={meal.micronutrients ?? undefined}
              error={error ?? undefined}
              pending={isPending}
              onSubmit={handleUpdate}
              onCancel={() => {
                setError(null);
                setIsEditing(false);
              }}
            />
          </div>
        ) : (
        <>
        <div className="flex flex-col gap-3 px-4">
          <div className="flex items-center justify-between border-b border-border py-2">
            <span className="text-sm text-muted-foreground">{t("date")}</span>
            <span className="font-semibold text-foreground">{formatDetailedDate(meal.date, locale)}</span>
          </div>
          <div className="flex items-center justify-between border-b border-border py-2">
            <span className="text-sm text-muted-foreground">{t("time")}</span>
            <span className="font-semibold text-foreground">{formatMealTime(meal.created_at, locale)}</span>
          </div>
          <div className="flex items-center justify-between border-b border-border py-2">
            <span className="text-sm text-muted-foreground">{t("calories")}</span>
            <span className="font-semibold text-foreground">{localizeDigits(meal.calories, locale)}</span>
          </div>
          <div className="flex items-center justify-between border-b border-border py-2">
            <span className="text-sm text-muted-foreground">{t("protein")}</span>
            <span className="font-semibold text-foreground">{localizeDigits(meal.protein, locale)}{t("gramUnit")}</span>
          </div>
          <div className="flex items-center justify-between border-b border-border py-2">
            <span className="text-sm text-muted-foreground">{t("carbs")}</span>
            <span className="font-semibold text-foreground">{localizeDigits(meal.carbs, locale)}{t("gramUnit")}</span>
          </div>
          <div className="flex items-center justify-between border-b border-border py-2">
            <span className="text-sm text-muted-foreground">{t("fat")}</span>
            <span className="font-semibold text-foreground">{localizeDigits(meal.fat, locale)}{t("gramUnit")}</span>
          </div>
          {meal.ingredients?.length ? (
            <section className="py-2" aria-labelledby="meal-ingredients-heading">
              <h3 id="meal-ingredients-heading" className="mb-3 text-sm font-semibold">{t("recipeIngredients")}</h3>
              {meal.serving_unit === "serving" && meal.serving_size != null && (
                <p className="mb-2 text-xs text-muted-foreground">{t(Number(meal.serving_size) === 1 ? "recipeServingsOne" : "recipeServingsMany", { n: Number(meal.serving_size) })}</p>
              )}
              <ul className="flex flex-col gap-2 text-sm">
                {meal.ingredients.map((ingredient, index) => (
                  <li key={index} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 break-words">{ingredient.name}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {localizeDigits(Number(Number(ingredient.quantity).toPrecision(6)), locale)}{" "}
                      {t(ingredient.unit === "g" ? "gramUnit" : ingredient.unit === "ml" ? "mlUnit" : "servingUnit")}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted-foreground">{t("recipeSnapshotHint")}</p>
            </section>
          ) : null}
        </div>

        {error && <p className="px-4 text-sm text-destructive">{error}</p>}

        <SheetFooter className="flex-col gap-2">
          <Button
            variant="outline"
            className="w-full"
            onClick={() => {
              setError(null);
              setConfirmDelete(false);
              setIsEditing(true);
            }}
          >
            {t("editMeal")}
          </Button>
          {confirmDelete ? (
            <div className="flex gap-2">
              <Button variant="destructive" className="flex-1" disabled={isPending} onClick={handleDelete}>
                {isPending ? t("deleting") : t("confirmDelete")}
              </Button>
              <Button variant="outline" className="flex-1" disabled={isPending} onClick={() => setConfirmDelete(false)}>
                {t("cancel")}
              </Button>
            </div>
          ) : (
            <Button variant="destructive" className="w-full" onClick={() => setConfirmDelete(true)}>
              {t("deleteMeal")}
            </Button>
          )}
        </SheetFooter>
        </>
        )}
        <MealMismatchDialog
          consistency={refusal?.state.details ?? null}
          values={refusal ? normalizeMealValues({
            calories: Number(refusal.formData.get("calories")) || 0,
            protein: Number(refusal.formData.get("protein")) || 0,
            carbs: Number(refusal.formData.get("carbs")) || 0,
            fat: Number(refusal.formData.get("fat")) || 0,
          }) : null}
          open={refusal !== null}
          onOpenChange={(open) => { if (!open) setRefusal(null); }}
          onEditValues={() => setRefusal(null)}
          onSaveAnyway={() => {
            if (!refusal) return;
            const confirmed = new FormData();
            for (const [key, value] of refusal.formData.entries()) confirmed.append(key, value);
            confirmed.set("confirmMismatch", "true");
            setRefusal(null);
            handleUpdate(confirmed);
          }}
          pending={isPending}
        />
      </SheetContent>
    </Sheet>
  );
}
