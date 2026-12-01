"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Pencil, Plus, Trash2 } from "lucide-react";
import { createRecipe, logRecipeDraft, updateRecipe } from "@/actions/recipes";
import { useLocale } from "@/components/providers/LocaleProvider";
import { useSelectedDate } from "@/components/providers/SelectedDateProvider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumericInput, type NumericValue } from "@/components/ui/NumericInput";
import { toast } from "@/components/ui/toast";
import { IngredientEditor } from "@/components/recipes/IngredientEditor";
import { RecipeNutrition } from "@/components/recipes/RecipeNutrition";
import { classifyMealConsistency } from "@/lib/nutrition/mealConsistency";
import type { TranslationKey } from "@/lib/i18n/dictionary";
import {
  macrosWithinBounds, recipeErrorKey, RECIPE_MAX_INGREDIENTS, resizeIngredient,
  scaleRecipeTotals, sumRecipeIngredients, type Recipe, type RecipeIngredient,
} from "@/lib/nutrition/recipes";
import { isDateString } from "@/lib/utils";

type Row = { id: string; ingredient: RecipeIngredient; quantity: NumericValue };

export function RecipeBuilder({ recipe, targetDate, today }: { recipe?: Recipe; targetDate: string; today: string }) {
  const { t } = useLocale();
  const router = useRouter();
  const { setSelectedDate } = useSelectedDate();
  const [name, setName] = useState(recipe?.name ?? "");
  const [rows, setRows] = useState<Row[]>(() => (recipe?.ingredients ?? []).map((ingredient, index) => ({ id: String(index), ingredient, quantity: ingredient.quantity })));
  const [splitServings, setSplitServings] = useState((recipe?.servings ?? 1) > 1);
  const [servings, setServings] = useState<NumericValue>(recipe?.servings ?? 1);
  const [servingsLogged, setServingsLogged] = useState<NumericValue>(1);
  const date = targetDate;
  const [savedId, setSavedId] = useState(recipe?.id);
  const [editor, setEditor] = useState<{ id?: string; ingredient?: RecipeIngredient } | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [isPending, startTransition] = useTransition();
  const ingredients = rows.map((row) => row.ingredient);
  const totals = sumRecipeIngredients(ingredients);
  const yieldCount = splitServings ? Number(servings) : 1;
  const validYield = Number.isInteger(yieldCount) && yieldCount >= 1 && yieldCount <= 100;
  const validLog = Number(servingsLogged) >= 0.01 && Number(servingsLogged) <= 100;
  const logTotals = scaleRecipeTotals({ ...totals, servings: validYield ? yieldCount : 1 }, Number(servingsLogged) || 1);
  const consistency = classifyMealConsistency(totals);
  const logConsistency = classifyMealConsistency(logTotals);
  const overLimit = !macrosWithinBounds(totals) || rows.some((row) => !macrosWithinBounds(row.ingredient));
  const invalidAmounts = rows.some((row) => row.quantity === "" || row.quantity <= 0 || row.quantity > 5_000);
  const invalidBase = !name.trim() || rows.length === 0 || !validYield || invalidAmounts || overLimit || consistency.status === "blocked";
  const invalidOptions = !validYield || !validLog;
  const invalidDate = !isDateString(date) || date > today;
  const logOverLimit = validYield && validLog && (!macrosWithinBounds(logTotals) || ingredients.some((ingredient) => ingredient.quantity * Number(servingsLogged) / yieldCount > 5_000));
  const invalidLog = invalidBase || invalidOptions || invalidDate || logOverLimit || logConsistency.status === "blocked";

  useEffect(() => { setSelectedDate(targetDate); }, [targetDate, setSelectedDate]);

  function changeQuantity(id: string, quantity: NumericValue) {
    setError(null);
    setRows((current) => current.map((row) => row.id !== id ? row : {
      ...row, quantity,
      ingredient: typeof quantity === "number" && quantity > 0 ? resizeIngredient(row.ingredient, quantity) : row.ingredient,
    }));
  }

  function submit(intent: "save" | "log") {
    setError(null);
    if (intent === "save" ? invalidBase : invalidLog) { setError("recipeInvalid"); return; }
    const input = { name: name.trim(), servings: yieldCount, ingredients };
    startTransition(async () => {
      if (intent === "save") {
        const result = savedId ? await updateRecipe(savedId, input) : await createRecipe(input);
        if (!result.data) { setError(result.code ? recipeErrorKey(result.code) : "recipeSaveError"); return; }
        setSavedId(result.data.id);
        toast.success(t("recipeSaved"));
        router.push(`/recipes?date=${date}`);
        router.refresh();
      } else {
        // Logging the current builder state also supports one-off combinations;
        // a recipe is never silently added to the library as a side effect.
        const result = await logRecipeDraft({ ...input, date, servingsLogged: Number(servingsLogged) });
        if (!result.success) { setError(result.code ? recipeErrorKey(result.code) : "recipeLogError"); return; }
        setSelectedDate(date);
        toast.success(t("recipeLogged"));
        router.push(date === today ? "/meals" : `/meals?date=${date}`);
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <header className="space-y-2 py-2">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-semibold text-foreground">{t("buildMeal")}</h1>
          <Link href={`/recipes?date=${date}`} className="flex min-h-11 shrink-0 items-center rounded-md px-2 text-sm text-muted-foreground hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50">{t("recipeLibraryLink")}</Link>
        </div>
        <p className="text-sm text-muted-foreground">{t("buildMealDescription")}</p>
      </header>
      <form id="recipe-builder" onSubmit={(event) => {
        event.preventDefault();
        const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
        submit(submitter?.value === "save" ? "save" : "log");
      }}>
        <fieldset disabled={isPending} className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label htmlFor="recipe-name">{t("recipeName")}</Label>
            <Input id="recipe-name" className="h-11" placeholder={t("recipeNamePlaceholder")} value={name} onChange={(event) => { setName(event.target.value); setError(null); }} maxLength={200} required />
          </div>
          <section aria-labelledby="recipe-ingredients-heading">
            <h2 id="recipe-ingredients-heading" className="mb-2 text-sm font-semibold">{t("recipeIngredients")}</h2>
            {rows.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">{t("recipeNoIngredients")}</p>
            ) : (
              <ul className="divide-y divide-border">
                {rows.map(({ id, ingredient, quantity }) => (
                  <li key={id} className="grid grid-cols-[minmax(0,1fr)_5rem_2.75rem] items-start gap-2 py-3">
                    <div className="min-w-0">
                      <button type="button" className="flex min-h-11 w-full items-center gap-2 rounded-md text-start font-medium focus-visible:ring-3 focus-visible:ring-ring/50" onClick={() => setEditor({ id, ingredient })}>
                        <span className="min-w-0 break-words">{ingredient.name}</span>
                        <Pencil className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                      </button>
                      <p className="text-xs tabular-nums text-muted-foreground">{t("rangeDayCalories", { n: ingredient.calories })}</p>
                    </div>
                    <div className="flex flex-col gap-1 [&_input]:h-11 [&_input]:text-center">
                      <label htmlFor={`quantity-${id}`} className="sr-only">{t("recipeIngredientAmount", { name: ingredient.name })}</label>
                      <NumericInput id={`quantity-${id}`} value={quantity} allowDecimal required max={5_000} onChange={(amount) => changeQuantity(id, amount)} />
                      <span className="text-center text-xs text-muted-foreground">{t(ingredient.unit === "g" ? "gramUnit" : ingredient.unit === "ml" ? "mlUnit" : "servingUnit")}</span>
                    </div>
                    <Button type="button" variant="ghost" size="icon" className="size-11 text-muted-foreground" aria-label={t("recipeRemoveIngredient", { name: ingredient.name })} onClick={() => setRows((current) => current.filter((row) => row.id !== id))}><Trash2 aria-hidden="true" /></Button>
                  </li>
                ))}
              </ul>
            )}
            <Button type="button" variant="outline" className="mt-3 h-12 w-full border-dashed" disabled={rows.length >= RECIPE_MAX_INGREDIENTS} onClick={() => setEditor({})}><Plus aria-hidden="true" />{t("recipeAddIngredient")}</Button>
            {rows.length >= RECIPE_MAX_INGREDIENTS && <p className="mt-2 text-xs text-muted-foreground">{t("recipeIngredientLimit")}</p>}
          </section>
          <details id="recipe-options" className="group rounded-xl border border-border">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3 text-sm focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
              <span>{t("recipeOptions")}</span>
              <ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
            </summary>
            <div className="flex flex-col gap-4 px-3 pb-4">
              <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={splitServings} onChange={(event) => setSplitServings(event.target.checked)} className="size-4 accent-primary" />{t("recipeUseServings")}
              </label>
              {splitServings && <div className="flex flex-col gap-2"><Label htmlFor="recipe-yield">{t("recipeYield")}</Label><NumericInput id="recipe-yield" value={servings} onChange={setServings} max={100} required /></div>}
              <div className="flex flex-col gap-2"><Label htmlFor="recipe-portions">{t("recipeServingsLogged")}</Label><NumericInput id="recipe-portions" value={servingsLogged} allowDecimal max={100} onChange={setServingsLogged} /></div>
              <p className="text-xs text-muted-foreground">{t("recipeFractionHint")}</p>
            </div>
          </details>
        </fieldset>
      </form>

      <section aria-labelledby="recipe-log-heading" className="sticky bottom-[calc(5rem+env(safe-area-inset-bottom))] -mx-4 border-t border-border bg-background px-4 pt-4 pb-2">
        <fieldset disabled={isPending} className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="recipe-log-heading" className="text-sm font-semibold">{t(Number(servingsLogged) === yieldCount ? "recipeTotalLabel" : "recipeLogPreview")}</h2>
            {validLog && Number(servingsLogged) !== yieldCount && <span className="text-xs text-muted-foreground">{t(Number(servingsLogged) === 1 ? "recipeServingsOne" : "recipeServingsMany", { n: Number(servingsLogged) })}</span>}
          </div>
          <div aria-live="polite" aria-atomic="true"><RecipeNutrition values={logTotals} compact /></div>
          {invalidOptions && <p role="alert" className="text-sm text-destructive">{t("recipeOptionsInvalid")}</p>}
          {invalidDate && <p role="alert" className="text-sm text-destructive">{t("recipeInvalid")}</p>}
          {(overLimit || logOverLimit) && <p role="alert" className="text-sm text-destructive">{t("recipeBounds")}</p>}
          {(consistency.status === "blocked" || logConsistency.status === "blocked") && <p role="alert" className="text-sm text-destructive">{t("recipeBlocked")}</p>}
          {consistency.status !== "blocked" && (consistency.status === "warning" || logConsistency.status === "warning") && <p className="text-xs text-muted-foreground">{t("recipeWarning")}</p>}
          {error && <p role="alert" className="text-sm text-destructive">{t(error)}</p>}
          <div className="flex flex-col gap-1">
            <Button type="submit" form="recipe-builder" value="log" className="h-11 w-full" disabled={isPending || invalidLog}>{isPending ? t("saving") : t("recipeLog")}</Button>
            <Button type="submit" form="recipe-builder" value="save" formNoValidate variant="ghost" className="h-11 w-full text-muted-foreground" disabled={isPending || invalidBase}>{savedId ? t("recipeUpdate") : t("recipeSaveForLater")}</Button>
          </div>
        </fieldset>
      </section>
      {editor && <IngredientEditor key={editor.id ?? "new"} ingredient={editor.ingredient} onClose={() => setEditor(null)} onSave={(ingredient) => {
        if (editor.id !== undefined) setRows((current) => current.map((row) => row.id === editor.id ? { ...row, ingredient, quantity: ingredient.quantity } : row));
        else setRows((current) => [...current, { id: crypto.randomUUID(), ingredient, quantity: ingredient.quantity }]);
        setEditor(null); setError(null);
      }} />}
    </div>
  );
}
