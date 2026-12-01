import Link from "next/link";
import { notFound } from "next/navigation";
import { getRecipe } from "@/actions/recipes";
import { RecipeBuilder } from "@/components/recipes/RecipeBuilder";
import { RecipeLoadError } from "@/components/recipes/RecipeLibrary";
import { getLocale } from "@/lib/i18n/locale";
import { t } from "@/lib/i18n/dictionary";
import { requireGoals } from "@/lib/server/requireGoals";
import { getSelectedDate, getTodayDateString } from "@/lib/server/session";
import { getLocalDateString, isDateString } from "@/lib/utils";

export default async function EditRecipePage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ date?: string }>;
}) {
  await requireGoals();
  const { id } = await params;
  if (!/^[1-9]\d*$/.test(id) || !Number.isSafeInteger(Number(id))) notFound();
  const [{ date }, today, result] = await Promise.all([
    searchParams,
    getTodayDateString(getLocalDateString),
    getRecipe(Number(id)),
  ]);
  if (result.code === "RECIPE_NOT_FOUND") notFound();
  const selectedDate = await getSelectedDate(today);
  const requestedDate = isDateString(date) ? date : selectedDate;
  const targetDate = isDateString(requestedDate) && requestedDate <= today ? requestedDate : today;
  const locale = await getLocale();

  return (
    <main className="flex-1 bg-background p-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto w-full max-w-md">
        {result.data ? <RecipeBuilder recipe={result.data} targetDate={targetDate} today={today} /> : (
          <div className="space-y-4">
            <Link href={`/recipes?date=${encodeURIComponent(targetDate)}`} className="inline-block rounded text-sm text-muted-foreground underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring">{t(locale, "goBack")}</Link>
            <h1 className="text-2xl font-semibold tracking-tight">{t(locale, "recipeEdit")}</h1>
            <RecipeLoadError />
          </div>
        )}
      </div>
    </main>
  );
}
