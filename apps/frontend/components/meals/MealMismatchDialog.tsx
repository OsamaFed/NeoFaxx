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
import { useLocale } from "@/components/providers/LocaleProvider";
import { MealConsistencyDetails } from "@/components/meals/MealConsistencyDetails";
import {
  type MealConsistency,
  type MealMacros,
} from "@/lib/nutrition/mealConsistency";

export function MealMismatchDialog({
  consistency,
  values,
  open,
  onOpenChange,
  onEditValues,
  onSaveAnyway,
  pending = false,
}: {
  consistency: MealConsistency | null;
  values: MealMacros | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onEditValues: () => void;
  /** Omitted for blocked values: there is no way to save them. */
  onSaveAnyway?: () => void;
  pending?: boolean;
}) {
  const { t } = useLocale();
  if (!consistency || !values) return null;

  const blocked = consistency.status === "blocked";

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="bg-card border-border">
        <AlertDialogHeader>
          <AlertDialogTitle className="text-foreground">
            {blocked ? t("mismatchBlockedTitle") : t("mismatchWarningTitle")}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-muted-foreground">
            {blocked ? t("mismatchBlockedBody") : t("mismatchWarningBody")}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <MealConsistencyDetails consistency={consistency} values={values} variant="full" />

        <AlertDialogFooter className="flex-col gap-2 sm:flex-col">
          <AlertDialogCancel onClick={onEditValues} className="w-full">
            {t("editValues")}
          </AlertDialogCancel>
          {!blocked && onSaveAnyway ? (
            <AlertDialogAction
              onClick={(event) => {
                // Keep the dialog from closing on its own; the caller closes it
                // at press time so a double tap cannot submit twice.
                event.preventDefault();
                onSaveAnyway();
              }}
              disabled={pending}
              className="w-full"
            >
              {t("saveAnyway")}
            </AlertDialogAction>
          ) : null}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
