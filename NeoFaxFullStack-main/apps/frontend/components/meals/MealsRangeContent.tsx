"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { MealSection } from "@/components/meals/MealSection";
import { useLocale } from "@/components/providers/LocaleProvider";
import { useSelectedDate } from "@/components/providers/SelectedDateProvider";
import { localizeDigits } from "@/lib/i18n/dictionary";
import { formatDetailedDate } from "@/lib/utils";
import type { Meal } from "@/actions/meals";

export type MealDayGroup = { date: string; meals: Meal[] };

export function groupMealsByDate(meals: Meal[] | null, newestFirst = false): MealDayGroup[] {
  const groups = new Map<string, Meal[]>();
  for (const meal of meals ?? []) {
    const dayMeals = groups.get(meal.date);
    if (dayMeals) dayMeals.push(meal);
    else groups.set(meal.date, [meal]);
  }
  const days = Array.from(groups.entries()).map(([date, dayMeals]) => ({ date, meals: dayMeals }));
  days.sort(({ date: a }, { date: b }) => (newestFirst ? (a < b ? 1 : -1) : a < b ? -1 : 1));
  return days;
}

export function MealsRangeContent({
  startDate,
  endDate,
  meals,
  title,
  emptyMessage,
  newestFirst = false,
  onLoadMore,
  hasMore = false,
  loading = false,
}: {
  startDate?: string;
  endDate?: string;
  meals: Meal[] | null;
  title?: string;
  emptyMessage?: string;
  newestFirst?: boolean;
  onLoadMore?: () => void;
  hasMore?: boolean;
  loading?: boolean;
}) {
  const { t, locale } = useLocale();
  const { today, setSelectedDate } = useSelectedDate();

  // A range has no single viewed day, so the global "+" should target today
  // rather than inherit a past day from an earlier single-day view.
  useEffect(() => {
    setSelectedDate(today);
  }, [today, setSelectedDate]);

  const groups = groupMealsByDate(meals, newestFirst);
  const subtitle = startDate && endDate ? `${formatDetailedDate(startDate, locale)} – ${formatDetailedDate(endDate, locale)}` : null;

  return (
    <main className="flex-1 bg-background">
      <div className="mx-auto flex w-full max-w-md flex-col gap-5 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <header className="flex items-center gap-3 py-2">
          <div className="flex min-w-0 flex-col gap-1">
            <h1 className="text-lg font-semibold text-foreground">{title ?? t("mealsInRange")}</h1>
            {subtitle ? (
              <p className="text-sm text-muted-foreground">{subtitle}</p>
            ) : null}
          </div>
        </header>

        {groups.length === 0 ? (
          <p className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            {emptyMessage ?? t("noMealsInRange")}
          </p>
        ) : (
          <div className="flex flex-col gap-6">
            {groups.map(({ date, meals: dayMeals }) => {
              const calories = dayMeals.reduce((sum, meal) => sum + Number(meal.calories), 0);
              return (
                <section key={date} className="flex flex-col gap-3">
                  <Link
                    href={`/meals?date=${date}`}
                    prefetch={false}
                    className="flex items-baseline justify-between gap-2 border-b border-border pb-2 focus-visible:ring-3 focus-visible:ring-ring/50"
                  >
                    <h2 className="text-sm font-semibold text-foreground">
                      {date === today ? t("today") : formatDetailedDate(date, locale)}
                    </h2>
                    <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                      {t("rangeDayCalories", { n: localizeDigits(calories, locale) })}
                    </span>
                  </Link>
                  <MealSection meals={dayMeals} />
                </section>
              );
            })}
          </div>
        )}

        {onLoadMore && hasMore ? (
          <div className="flex justify-center">
            <Button variant="outline" onClick={onLoadMore} disabled={loading || !hasMore}>
              {loading ? t("loading") : t("loadMore")}
            </Button>
          </div>
        ) : null}
      </div>
    </main>
  );
}
