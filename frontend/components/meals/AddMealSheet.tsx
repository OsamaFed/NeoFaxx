"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useTransition } from "react";
import dynamic from "next/dynamic";
import { addMeal, type MealActionState } from "@/actions/meals";
import type { FoodMacros, ScanResult } from "@/actions/food";
import { ScanResultSheet } from "@/components/meals/scan/ScanResultSheet";
import { MealForm } from "@/components/meals/MealForm";
import { QuickAddForm } from "@/components/meals/QuickAddForm";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { useLocale } from "@/components/providers/LocaleProvider";
import { useSelectedDate } from "@/components/providers/SelectedDateProvider";
import { impliedCalories } from "@/lib/nutrition/macroMatch";
import { mealNeedsAttention } from "@/lib/nutrition/mealConsistency";
import { translateServerError } from "@/lib/i18n/serverErrors";
import { cn } from "@/lib/utils";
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

// Load the heavy scanner/camera chunks only after the user chooses their mode.
const BarcodeScanner = dynamic(
  () => import("@/components/meals/scan/BarcodeScanner").then((m) => m.BarcodeScanner),
  { ssr: false }
);
const CameraCapture = dynamic(
  () => import("@/components/meals/scan/CameraCapture").then((m) => m.CameraCapture),
  { ssr: false }
);

type Mode = "quick" | "manual" | "barcode" | "photo";
type PendingScan = {
  name?: string;
  calories: number | null;
  protein: number | null;
  carbs: number | null;
  fat: number | null;
  servingSize?: number | null;
  micronutrients?: Record<string, number>;
  warning?: string;
  scanToken?: string | null;
};

export function AddMealSheet({
  initialMode = "manual",
  targetDate,
}: {
  initialMode?: Mode;
  targetDate: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode);
  const [pendingScan, setPendingScan] = useState<PendingScan | null>(null);
  const [incompleteBarcodeMacros, setIncompleteBarcodeMacros] = useState<FoodMacros | null>(null);
  const [state, action, pending] = useActionState<MealActionState, FormData>(addMeal, {});
  const [isPending, startTransition] = useTransition();
  const [formKey, setFormKey] = useState(0);
  const { t, locale } = useLocale();
  const { setSelectedDate, today } = useSelectedDate();

  // A direct visit to /meals/add?date=X may carry a day that is not yet stored
  // globally (e.g. a bookmarked add link); adopt it so every exit path and the
  // analytics agree on the same day.
  useEffect(() => {
    setSelectedDate(targetDate);
  }, [targetDate, setSelectedDate]);

  useEffect(() => {
    if (state?.success) {
      toast.success(t("mealAddedKeepAdding"), { id: "meal-saved" });
      const resetTimeout = setTimeout(() => setFormKey((k) => k + 1), 0);
      return () => clearTimeout(resetTimeout);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  // Exiting the add flow must land back on the day the meal was added to, not
  // on today. A bare /meals is kept for today to match the existing URL shape.
  function returnToMeals() {
    router.push(targetDate === today ? "/meals" : `/meals?date=${targetDate}`);
  }

  function handleManualSubmit(formData: FormData) {
    startTransition(() => action(formData));
  }

  function handleBarcodeFound(macros: FoodMacros) {
    if (macros.needsManualScan) {
      setIncompleteBarcodeMacros(macros);
      return;
    }
    const { calories, protein, carbs, fat } = macros;
    const completeNumbers =
      typeof calories === "number" &&
      typeof protein === "number" &&
      typeof carbs === "number" &&
      typeof fat === "number";
    setPendingScan({
      name: macros.name,
      calories,
      protein,
      carbs,
      fat,
      servingSize: 100,
      scanToken: macros.scanToken ?? null,
      // Same status function the backend uses, so the warning shown here and
      // the persisted validation_status can never disagree. The upstream flag
      // alone would miss a mismatch it did not compute.
      warning:
        completeNumbers && mealNeedsAttention({ calories, protein, carbs, fat })
          ? t("labelMismatchWarning", {
              implied: Math.round(impliedCalories({ protein, carbs, fat }) * 10) / 10,
              cal: calories,
            })
          : undefined,
    });
  }

  function handlePhotoScanned(result: ScanResult) {
    const { calories, protein, carbs, fat } = result.macros;
    setPendingScan({
      calories,
      protein,
      carbs,
      fat,
      servingSize: result.macros.servingSize,
      micronutrients: result.additionalNutrients,
      scanToken: result.scanToken ?? null,
      warning: mealNeedsAttention({ calories, protein, carbs, fat })
        ? t("labelMismatchWarning", {
            implied: Math.round(impliedCalories({ protein, carbs, fat }) * 10) / 10,
            cal: calories,
          })
        : undefined,
    });
  }

  if (pendingScan) {
    return (
      <ScanResultSheet
        macros={pendingScan}
        warning={pendingScan.warning}
        scanToken={pendingScan.scanToken ?? undefined}
        onAdded={() => setPendingScan(null)}
        onCancel={() => setPendingScan(null)}
        targetDate={targetDate}
      />
    );
  }

  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-border bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">{t("addMeal")}</h2>
          <p className="text-sm text-muted-foreground">{t("chooseHowToAdd")}</p>
        </div>
        <Button variant="outline" size="sm" onClick={returnToMeals}>
          {t("done")}
        </Button>
      </div>

      <div
        className="grid grid-cols-4 gap-1 rounded-lg bg-muted p-1"
        role="group"
        aria-label={t("addMeal")}
      >
        {(["quick", "manual", "barcode", "photo"] as Mode[]).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "rounded-md px-2 py-2 text-xs focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
              mode === m
                ? "bg-background font-medium text-foreground shadow-sm"
                : "text-muted-foreground"
            )}
          >
            {m === "quick" ? t("quick") : m === "manual" ? t("manual") : m === "barcode" ? t("barcode") : t("photo")}
          </button>
        ))}
      </div>

      {mode === "quick" && (
        <QuickAddForm
          key={formKey}
          error={state?.message ? translateServerError(locale, state.message) : undefined}
          pending={pending || isPending}
          onSubmit={handleManualSubmit}
          onCancel={returnToMeals}
          targetDate={targetDate}
        />
      )}

      {mode === "manual" && (
        <MealForm
          key={formKey}
          mode="manual"
          error={state?.message ? translateServerError(locale, state.message) : undefined}
          pending={pending || isPending}
          onSubmit={handleManualSubmit}
          onCancel={returnToMeals}
          targetDate={targetDate}
        />
      )}

      {mode === "barcode" && <BarcodeScanner onFound={handleBarcodeFound} />}
      {mode === "photo" && <CameraCapture onScanned={handlePhotoScanned} />}

      <AlertDialog
        open={incompleteBarcodeMacros !== null}
        onOpenChange={(open) => { if (!open) setIncompleteBarcodeMacros(null); }}
      >
        <AlertDialogContent className="bg-card border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-foreground">{t("someValuesMissing")}</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground">
              {t("barcodeMissingDesc")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => { setMode("photo"); setIncompleteBarcodeMacros(null); }}
            >
              {t("scanLabelInstead")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (incompleteBarcodeMacros) {
                  setPendingScan({
                    name: incompleteBarcodeMacros.name,
                    calories: incompleteBarcodeMacros.calories,
                    protein: incompleteBarcodeMacros.protein,
                    carbs: incompleteBarcodeMacros.carbs,
                    fat: incompleteBarcodeMacros.fat,
                    warning: t("missingProductValues"),
                  });
                }
                setIncompleteBarcodeMacros(null);
              }}
            >
              {t("enterManually")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
