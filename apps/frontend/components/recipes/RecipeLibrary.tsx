"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deleteRecipe, type Recipe } from "@/actions/recipes";
import { RecipeLogSheet } from "@/components/recipes/RecipeLogSheet";
import { useLocale } from "@/components/providers/LocaleProvider";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { localizeDigits } from "@/lib/i18n/dictionary";
import { recipeErrorKey, scaleRecipeTotals } from "@/lib/nutrition/recipes";

export function RecipeLoadError() {
  const { t } = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-4 rounded-xl border border-border bg-card p-4">
      <p role="alert" className="text-sm text-muted-foreground">{t("recipeLoadError")}</p>
      <Button variant="outline" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
        {pending ? t("loading") : t("recipeRetry")}
      </Button>
    </div>
  );
}

export function RecipeLibrary({ recipes, targetDate, today }: {
  recipes: Recipe[] | null;
  targetDate: string;
  today: string;
}) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [deletedIds, setDeletedIds] = useState<Set<number>>(() => new Set());
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [error, setError] = useState<{ id: number; text: string } | null>(null);
  const [loggingRecipe, setLoggingRecipe] = useState<Recipe | null>(null);
  const dateQuery = `?date=${encodeURIComponent(targetDate)}`;
  const visibleRecipes = recipes?.filter((recipe) => !deletedIds.has(recipe.id)).sort(
    (a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id,
  );

  function handleDelete(id: number) {
    if (pending) return;
    setError(null);
    startTransition(async () => {
      try {
        const result = await deleteRecipe(id);
        if (!result.success) {
          setError({ id, text: t(result.code ? recipeErrorKey(result.code) : "recipeDeleteError") });
          return;
        }
        // Keep deleted cards hidden even while refresh still supplies old props.
        setDeletedIds((previous) => new Set([...previous, id]));
        setConfirmId(null);
        toast.success(t("recipeDeleted"));
        router.refresh();
      } catch {
        setError({ id, text: t("recipeDeleteError") });
      }
    });
  }

  return (
    <div className="space-y-5">
      <header className="space-y-3">
        <Link href={`/meals${dateQuery}`} className="inline-block rounded text-sm text-muted-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">
          {t("goBack")}
        </Link>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{t("recipes")}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t("recipesDescription")}</p>
        </div>
        <Link
          data-tour="new-recipe"
          href={`/recipes/new${dateQuery}`}
          className={buttonVariants({ className: "w-full" })}
          aria-disabled={pending}
          tabIndex={pending ? -1 : undefined}
          onClick={(event) => { if (pending) event.preventDefault(); }}
        >
          {t("newRecipe")}
        </Link>
      </header>

      {recipes === null ? <RecipeLoadError /> : visibleRecipes?.length === 0 ? (
        <div className="space-y-2 rounded-xl border border-border bg-card p-5">
          <h2 className="font-semibold">{t("recipeEmptyTitle")}</h2>
          <p className="text-sm text-muted-foreground">{t("recipeEmptyDescription")}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visibleRecipes?.map((recipe) => {
            const totals = scaleRecipeTotals(recipe, 1);
            return (
              <li key={recipe.id} className="space-y-4 rounded-xl border border-border bg-card p-4">
                <div>
                  <h2 className="break-words text-lg font-semibold">{recipe.name}</h2>
                  <p className="text-sm text-muted-foreground">{t("recipeYieldCount", { n: recipe.servings })}</p>
                </div>
                <div>
                  <p className="mb-2 text-xs text-muted-foreground">{t("recipePerServing")}</p>
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                    {(["calories", "protein", "carbs", "fat"] as const).map((macro) => (
                      <div key={macro} className="flex items-baseline justify-between gap-2">
                        <dt className="text-muted-foreground">{t(macro)}</dt>
                        <dd className="font-medium tabular-nums">{localizeDigits(totals[macro], locale)}{macro !== "calories" && t("gramUnit")}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
                {error?.id === recipe.id && <p role="alert" className="text-sm text-destructive">{error.text}</p>}
                {confirmId === recipe.id ? (
                  <div className="space-y-3 border-t border-border pt-3">
                    <h3 className="font-medium">{t("recipeDeleteTitle")}</h3>
                    <p className="text-sm text-muted-foreground">{t("recipeDeleteDescription")}</p>
                    <div className="flex gap-2">
                      <Button variant="destructive" disabled={pending} onClick={() => handleDelete(recipe.id)}>
                        {pending ? t("deleting") : t("confirmDelete")}
                      </Button>
                      <Button variant="outline" disabled={pending} onClick={() => { setConfirmId(null); setError(null); }}>{t("cancel")}</Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2 border-t border-border pt-3">
                    <Button disabled={pending} onClick={() => setLoggingRecipe(recipe)}>{t("recipeLog")}</Button>
                    <Link
                      href={`/recipes/${recipe.id}/edit${dateQuery}`}
                      className={buttonVariants({ variant: "outline" })}
                      aria-disabled={pending}
                      tabIndex={pending ? -1 : undefined}
                      onClick={(event) => { if (pending) event.preventDefault(); }}
                    >{t("recipeEdit")}</Link>
                    <Button variant="ghost" disabled={pending} onClick={() => { setConfirmId(recipe.id); setError(null); }}>{t("recipeDelete")}</Button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {loggingRecipe && (
        <RecipeLogSheet
          key={loggingRecipe.id}
          recipe={loggingRecipe}
          targetDate={targetDate}
          today={today}
          open
          onOpenChange={(open) => { if (!open) setLoggingRecipe(null); }}
        />
      )}
    </div>
  );
}
