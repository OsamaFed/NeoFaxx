"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { logRecipe, type Recipe } from "@/actions/recipes";
import { useLocale } from "@/components/providers/LocaleProvider";
import { useSelectedDate } from "@/components/providers/SelectedDateProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { localizeDigits } from "@/lib/i18n/dictionary";
import { macrosWithinBounds, recipeErrorKey, scaleRecipeTotals } from "@/lib/nutrition/recipes";
import { isDateString } from "@/lib/utils";
import { classifyMealConsistency } from "@/lib/nutrition/mealConsistency";

export function RecipeLogSheet({ recipe, targetDate, today, open, onOpenChange }: {
  recipe: Recipe;
  targetDate: string;
  today: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t, locale } = useLocale();
  const { setSelectedDate, today: clientToday } = useSelectedDate();
  const router = useRouter();
  const id = useId();
  const maxDate = isDateString(clientToday) ? clientToday : today;
  const date = targetDate;
  const [servings, setServings] = useState("1");
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const count = Number(servings);
  const validCount = servings.trim() !== "" && Number.isFinite(count) && count >= 0.01 && count <= 100;
  const totals = validCount ? scaleRecipeTotals(recipe, count) : null;
  const withinBounds = totals !== null && macrosWithinBounds(totals) && recipe.ingredients.every((ingredient) => ingredient.quantity * count / recipe.servings <= 5_000);
  const consistency = totals ? classifyMealConsistency(totals) : null;
  const blocked = consistency?.status === "blocked";
  const validDate = isDateString(date) && date <= maxDate;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || !validCount || !validDate || !withinBounds || blocked) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await logRecipe(recipe.id, { date, servingsLogged: count });
        if (!result.success && !result.data) {
          setError(t(result.code ? recipeErrorKey(result.code) : "recipeLogError"));
          return;
        }
        setSelectedDate(date);
        toast.success(t("recipeLogged"));
        onOpenChange(false);
        router.refresh();
      } catch {
        setError(t("recipeLogError"));
      }
    });
  }

  return (
    <Sheet open={open} onOpenChange={(next) => { if (!pending) onOpenChange(next); }}>
      <SheetContent side="bottom" showCloseButton={!pending} className="max-h-[90dvh] overflow-y-auto border-border bg-card">
        <div className="mx-auto w-full max-w-md">
          <SheetHeader>
            <SheetTitle>{t("recipeLog")}</SheetTitle>
            <SheetDescription className="break-words">{recipe.name}</SheetDescription>
          </SheetHeader>
          <form onSubmit={handleSubmit}>
            <div className="space-y-4 px-4">
              <div className="space-y-2">
                <label htmlFor={`${id}-servings`} className="text-sm font-medium">{t("recipeServingsLogged")}</label>
                <Input id={`${id}-servings`} type="number" inputMode="decimal" min="0.01" max="100" step="any" required value={servings} disabled={pending} aria-describedby={`${id}-hint`} onChange={(event) => { setServings(event.target.value); setError(null); }} />
                <p id={`${id}-hint`} className="text-xs text-muted-foreground">{t("recipeFractionHint")}</p>
              </div>
              {totals && (
                <section className="space-y-3 rounded-xl border border-border p-4" aria-labelledby={`${id}-preview`}>
                  <h3 id={`${id}-preview`} className="text-sm font-semibold">{t("recipeLogPreview")}</h3>
                  <dl className="space-y-2 text-sm" aria-live="polite" aria-atomic="true">
                    {(["calories", "protein", "carbs", "fat"] as const).map((macro) => (
                      <div key={macro} className="flex justify-between gap-4">
                        <dt className="text-muted-foreground">{t(macro)}</dt>
                        <dd className="font-medium tabular-nums">{localizeDigits(totals[macro], locale)}{macro !== "calories" && t("gramUnit")}</dd>
                      </div>
                    ))}
                  </dl>
                  <details className="border-t border-border pt-3">
                    <summary className="cursor-pointer rounded text-sm focus-visible:outline-2 focus-visible:outline-ring">{t("recipeIngredients")}</summary>
                    <ul className="mt-3 space-y-2 text-sm">
                      {recipe.ingredients.map((ingredient, index) => (
                        <li key={index} className="flex justify-between gap-4">
                          <span className="min-w-0 break-words">{ingredient.name}</span>
                          <span className="shrink-0 text-muted-foreground">
                            {localizeDigits(Math.round(ingredient.quantity * count / recipe.servings * 100) / 100, locale)}{" "}
                            {t(ingredient.unit === "g" ? "gramUnit" : ingredient.unit === "ml" ? "mlUnit" : "servingUnit")}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 text-xs text-muted-foreground">{t("recipeSnapshotHint")}</p>
                  </details>
                </section>
              )}
              {totals && !withinBounds && <p role="alert" className="text-sm text-destructive">{t("recipeBounds")}</p>}
              {blocked && <p role="alert" className="text-sm text-destructive">{t("recipeBlocked")}</p>}
              {consistency?.status === "warning" && <p className="text-xs text-muted-foreground">{t("recipeWarning")}</p>}
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            </div>
            <SheetFooter>
              <Button type="submit" disabled={pending || !validCount || !validDate || !withinBounds || blocked}>{pending ? t("adding") : t("recipeLog")}</Button>
              <Button type="button" variant="outline" disabled={pending} onClick={() => onOpenChange(false)}>{t("cancel")}</Button>
            </SheetFooter>
          </form>
        </div>
      </SheetContent>
    </Sheet>
  );
}
