"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Meal } from "@/actions/meals";
import { useLocale } from "@/components/providers/LocaleProvider";
import { MealConsistencyDetails } from "@/components/meals/MealConsistencyDetails";
import {
  classifyMealConsistency,
  normalizeMealValues,
} from "@/lib/nutrition/mealConsistency";

export function MealWarningDialog({
  meal,
  open,
  onOpenChange,
  onEdit,
}: {
  meal: Meal | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEdit: (meal: Meal) => void;
}) {
  const { t } = useLocale();
  if (!meal) return null;

  const values = normalizeMealValues({
    calories: meal.calories,
    protein: meal.protein,
    carbs: meal.carbs,
    fat: meal.fat,
  });
  const consistency = classifyMealConsistency(values);

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="bg-card border-border">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-foreground">{t("warningIndicatorTitle")}</AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground">
            {t("mismatchWarningBody")}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <MealConsistencyDetails consistency={consistency} values={values} variant="compact" />

        <AlertDialogFooter className="flex-col gap-2 sm:flex-col">
          <AlertDialogCancel className="w-full">{t("cancel")}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(event) => {
              event.preventDefault();
              onEdit(meal);
            }}
            className="w-full"
          >
            {t("editMealFromWarning")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
