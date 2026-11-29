"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { Camera, PenLine, ScanBarcode, Zap } from "lucide-react";
import type { FoodMacros, ScanResult } from "@/actions/food";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumericInput, type NumericValue } from "@/components/ui/NumericInput";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { useLocale } from "@/components/providers/LocaleProvider";
import {
  changeIngredientMacro, changeIngredientQuantity, createIngredientDraft,
  ingredientFromDraft, macrosWithinBounds, type IngredientDraft, type RecipeIngredient, type RecipeUnit,
} from "@/lib/nutrition/recipes";
import { MAX_CALORIES, MAX_MACRO_GRAMS } from "@/lib/limits";
import type { TranslationKey } from "@/lib/i18n/dictionary";

const BarcodeScanner = dynamic(() => import("@/components/meals/scan/BarcodeScanner").then((module) => module.BarcodeScanner), { ssr: false });
const CameraCapture = dynamic(() => import("@/components/meals/scan/CameraCapture").then((module) => module.CameraCapture), { ssr: false });
type Source = "quick" | "manual" | "barcode" | "photo";
type FormState = { ingredient?: RecipeIngredient; draft?: IngredientDraft; hint: TranslationKey; rescale: boolean; missing?: boolean; requiresLabelWeight?: boolean };

export function IngredientEditor({ ingredient, onSave, onClose }: {
  ingredient?: RecipeIngredient;
  onSave: (ingredient: RecipeIngredient) => void;
  onClose: () => void;
}) {
  const { t } = useLocale();
  const [source, setSource] = useState<Source | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [form, setForm] = useState<FormState | null>(() => ingredient
    ? { ingredient, hint: "recipeQuantityHint", rescale: true } : null);

  function barcodeFound(result: FoodMacros) {
    const complete = [result.calories, result.protein, result.carbs, result.fat].every((value) => typeof value === "number");
    if (!complete || result.needsManualScan) {
      setForm({ hint: "missingProductValues", rescale: true, missing: true, draft: {
        name: result.name ?? "", quantity: 100, unit: "g", basis: null,
        calories: result.calories ?? "", protein: result.protein ?? "", carbs: result.carbs ?? "", fat: result.fat ?? "",
      } });
      return;
    }
    const basis = { quantity: 100, calories: result.calories!, protein: result.protein!, carbs: result.carbs!, fat: result.fat! };
    setForm({
      ingredient: { name: result.name ?? "", unit: "g", ...basis, basis },
      hint: "recipeBarcodeHint", rescale: true,
    });
  }

  function photoScanned(result: ScanResult) {
    if (result.imageStatus !== "valid") { setError("recipeScanInvalid"); return; }
    // The scanner reports the gram weight for the same nutrition column. Never
    // assume a label is per 100 g, or reinterpret an unknown serving as 1 g.
    const { calories, protein, carbs, fat, servingSize } = result.macros;
    const knownWeight = typeof servingSize === "number" && Number.isFinite(servingSize) && servingSize > 0 && servingSize <= MAX_MACRO_GRAMS;
    if (knownWeight) {
      const basis = { quantity: servingSize, calories, protein, carbs, fat };
      setForm({
        ingredient: { name: "", unit: "g", ...basis, basis },
        hint: "recipePhotoHint", rescale: true,
      });
    } else {
      // Typing the initial label weight (e.g. 3 -> 30) establishes its basis;
      // it must not multiply nutrition on each keystroke. Added ingredients
      // subsequently resize from this user-confirmed weight as usual.
      setForm({
        draft: { name: "", quantity: "", unit: "g", calories, protein, carbs, fat, basis: null },
        hint: "recipePhotoWeightHint", rescale: false, requiresLabelWeight: true,
      });
    }
  }

  function choose(next: Source) {
    setSource(next);
    setError(null);
    if (next === "manual") setForm({ hint: "recipeManualHint", rescale: false });
    if (next === "quick") setForm({
      draft: { ...createIngredientDraft(), quantity: 1, unit: "serving", protein: 0, carbs: 0, fat: 0 },
      hint: "recipeQuickHint", rescale: false,
    });
  }

  return (
    <Sheet open onOpenChange={(open) => { if (!open) onClose(); }}>
      <SheetContent side="bottom" className="max-h-[90dvh] overflow-y-auto bg-card">
        <SheetHeader className="mx-auto w-full max-w-md pe-12">
          <SheetTitle>{t(ingredient ? "recipeEditIngredient" : "recipeAddIngredient")}</SheetTitle>
          <SheetDescription>{t(form?.hint ?? "recipeChooseSource")}</SheetDescription>
        </SheetHeader>
        <div className="mx-auto w-full max-w-md px-4 pb-6">
          {form ? (
            <IngredientFields initial={form} editing={Boolean(ingredient)} onSave={onSave} onCancel={onClose} />
          ) : source === "barcode" ? <BarcodeScanner onFound={barcodeFound} />
            : source === "photo" ? <CameraCapture onScanned={photoScanned} />
              : (
                <div className="grid grid-cols-2 gap-2">
                  {([
                    { source: "manual", label: "manual", icon: PenLine },
                    { source: "quick", label: "quickAdd", icon: Zap },
                    { source: "barcode", label: "barcode", icon: ScanBarcode },
                    { source: "photo", label: "photo", icon: Camera },
                  ] as const).map(({ source: option, label, icon: Icon }) => (
                    <Button key={option} variant="outline" className="h-20 flex-col gap-2 px-2" onClick={() => choose(option)}>
                      <Icon aria-hidden="true" />{t(label)}
                    </Button>
                  ))}
                </div>
              )}
          {error && <p role="alert" className="mt-3 text-sm text-destructive">{t(error)}</p>}
          {!form && source && <Button variant="ghost" className="mt-3" onClick={() => { setSource(null); setError(null); }}>{t("goBack")}</Button>}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function IngredientFields({ initial, editing, onSave, onCancel }: {
  initial: FormState;
  editing: boolean;
  onSave: (ingredient: RecipeIngredient) => void;
  onCancel: () => void;
}) {
  const { t } = useLocale();
  const [draft, setDraft] = useState<IngredientDraft>(() => initial.draft ?? createIngredientDraft(initial.ingredient));
  const [submitted, setSubmitted] = useState(false);
  const [unitChanged, setUnitChanged] = useState(false);
  const amountValid = typeof draft.quantity === "number" && draft.quantity > 0 && draft.quantity <= MAX_MACRO_GRAMS;
  const ingredient = amountValid ? ingredientFromDraft(draft) : null;
  const overLimit = ingredient !== null && !macrosWithinBounds(ingredient);
  const missing = !draft.name.trim() || draft.calories === "" || (initial.missing && [draft.protein, draft.carbs, draft.fat].some((value) => value === ""));

  function updateMacro(key: "calories" | "protein" | "carbs" | "fat", value: NumericValue) {
    setDraft((current) => changeIngredientMacro(current, key, value));
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={(event) => {
      event.preventDefault(); setSubmitted(true);
      if (!ingredient || missing || overLimit) return;
      onSave(ingredient);
    }}>
      <div className="flex flex-col gap-2">
        <Label htmlFor="ingredient-name">{t("recipeIngredientName")}</Label>
        <Input id="ingredient-name" value={draft.name} maxLength={200} required onChange={(event) => setDraft({ ...draft, name: event.target.value })} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="ingredient-quantity">{t(initial.requiresLabelWeight && draft.unit === "g" ? "recipeLabelWeight" : "amount")}</Label>
        <div className="flex gap-2">
          <NumericInput id="ingredient-quantity" value={draft.quantity} allowDecimal required max={MAX_MACRO_GRAMS}
            onChange={(quantity) => setDraft((current) => changeIngredientQuantity(current, quantity, initial.rescale && !unitChanged))} />
          <select aria-label={t("servingUnitLabel")} value={draft.unit}
            onChange={(event) => {
              // A serving -> grams edit establishes a new nutrition reference;
              // it is not a mass conversion or a request to multiply by grams.
              setUnitChanged(true);
              setDraft({ ...draft, unit: event.target.value as RecipeUnit, basis: null });
            }}
            className="rounded-md border border-input bg-background px-3 text-sm text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">
            <option value="g">{t("gramUnit")}</option><option value="ml">{t("mlUnit")}</option><option value="serving">{t("servingUnit")}</option>
          </select>
        </div>
        {unitChanged && <p className="text-xs text-muted-foreground">{t("recipeUnitHint")}</p>}
      </div>
      <div className="grid grid-cols-2 gap-3">
        {(["calories", "protein", "carbs", "fat"] as const).map((key) => (
          <div key={key} className="flex flex-col gap-2">
            <Label htmlFor={`ingredient-${key}`}>{t(key === "calories" ? key : `${key}G`)}</Label>
            <NumericInput id={`ingredient-${key}`} value={draft[key]} onChange={(value) => updateMacro(key, value)}
              allowDecimal={key !== "calories"} required={key === "calories" || initial.missing}
              max={key === "calories" ? MAX_CALORIES : MAX_MACRO_GRAMS} />
          </div>
        ))}
      </div>
      {overLimit && <p role="alert" className="text-sm text-destructive">{t("recipeBounds")}</p>}
      {submitted && (!amountValid || missing) && <p role="alert" className="text-sm text-destructive">{t("recipeIngredientRequired")}</p>}
      <div className="flex gap-2">
        <Button type="submit" className="h-10 flex-1" disabled={overLimit}>{t(editing ? "recipeIngredientSave" : "recipeIngredientAdd")}</Button>
        <Button type="button" variant="outline" className="h-10" onClick={onCancel}>{t("cancel")}</Button>
      </div>
    </form>
  );
}
