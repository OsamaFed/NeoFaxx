"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { BookOpen, CalendarDays, ChevronLeft, ChevronRight, History } from "lucide-react";
import { CaloriesRing } from "@/components/meals/CaloriesRing";
import { MacroStats } from "@/components/meals/MacroStats";
import { MealSection } from "@/components/meals/MealSection";
import { useLocale } from "@/components/providers/LocaleProvider";
import { useSelectedDate } from "@/components/providers/SelectedDateProvider";
import type { DayData } from "@/actions/meals";
import { formatDetailedDate, isDateString, shiftDateString } from "@/lib/utils";

export function MealsContent({ targetDate, dayData }: { targetDate: string; dayData: DayData | null }) {
  const { t, locale } = useLocale();
  const router = useRouter();
  const { selectedDate, setSelectedDate, today } = useSelectedDate();
  // In RTL, "previous" sits on the visual right and "next" on the visual
  // left, so the chevrons need to point the opposite way from LTR.

  const PrevIcon = locale === "ar" ? ChevronRight : ChevronLeft;
  const NextIcon = locale === "ar" ? ChevronLeft : ChevronRight;
  const stats = dayData?.stats ?? null;
  const meals = dayData?.meals ?? [];
  const isToday = targetDate === today;

  // The URL day is authoritative for this view (a direct link with ?date= may
  // differ from the stored global day), so fold it into the shared selection.
  // Only adopt a newly rendered day, not unrelated provider updates while
  // navigation/refresh is pending (in particular the midnight rollover).
  const syncedDateRef = useRef<string | null>(null);
  useEffect(() => {
    if (syncedDateRef.current === targetDate) return;
    syncedDateRef.current = targetDate;
    if (selectedDate !== targetDate) setSelectedDate(targetDate);
  }, [selectedDate, targetDate, setSelectedDate]);

  function handlePickDate(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = event.target.value;
    // An empty value means the picker was cancelled; keep the current day.

    if (!isDateString(picked)) return;
    if (picked === targetDate) return;
    // Let the destination adopt the URL day and invalidate once. Updating the
    // cookie here would refresh the old route immediately before this push.
    router.push(`/meals?date=${picked}`);
  }

  return (
    <main className="flex-1 bg-background">
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <header className="flex flex-col gap-3 py-2">
          <div className="flex items-center justify-between">
            <Link href={`/meals?date=${shiftDateString(targetDate, -1)}`} prefetch={false} className="flex h-9 w-9 items-center justify-center rounded-full text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-muted" aria-label={t("previousDay")}>
              <PrevIcon className="h-5 w-5" />
            </Link>
            <div className="flex flex-col items-center gap-1.5">
              <label data-tour="day-picker" className="flex cursor-pointer items-center gap-2 rounded-full border border-border bg-card px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-muted active:bg-muted focus-within:ring-3 focus-within:ring-ring/50">
                <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <h1 className="text-sm font-medium text-foreground">
                  {isToday ? t("today") : formatDetailedDate(targetDate, locale)}
                </h1>
                <input
                  type="date"
                  value={targetDate}
                  max={today}
                  onChange={handlePickDate}
                  aria-label={t("pickDate")}
                  className="sr-only"
                />
              </label>
              {!isToday && (
                <Link
                  href={`/meals?date=${today}`}
                  prefetch={false}
                  className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {t("backToToday")}
                </Link>
              )}
            </div>
            {isToday ? (
              <button
                type="button"
                onClick={() => router.push("/meals/history")}
                className="flex h-9 w-9 items-center justify-center rounded-full text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-muted"
                aria-label={t("history")}
              >
                <History className="h-5 w-5" />
              </button>
            ) : (
              <Link href={`/meals?date=${shiftDateString(targetDate, 1)}`} prefetch={false} className="flex h-9 w-9 items-center justify-center rounded-full text-foreground hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 active:bg-muted" aria-label={t("nextDay")}>
                <NextIcon className="h-5 w-5" />
              </Link>
            )}
          </div>
        </header>

        {stats ? (
          <>
            <CaloriesRing consumed={stats.calories.consumed} goal={stats.calories.goal} />
            <MacroStats
              protein={{ label: t("protein"), consumed: stats.protein.consumed, goal: stats.protein.goal }}
              carbs={{ label: t("carbs"), consumed: stats.carbs.consumed, goal: stats.carbs.goal }}
              fat={{ label: t("fat"), consumed: stats.fat.consumed, goal: stats.fat.goal }}
            />
          </>
        ) : (
          <p className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
            {t("unableDayStats")}
          </p>
        )}

        <Link href={`/recipes?date=${targetDate}`} className="flex min-h-11 items-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-medium focus-visible:ring-3 focus-visible:ring-ring/50 hover:bg-muted">
          <BookOpen className="size-4" aria-hidden="true" />{t("recipes")}
        </Link>
        <MealSection meals={meals} />
      </div>
    </main>
  );
}
