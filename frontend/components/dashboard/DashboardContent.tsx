"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localizeDigits } from "@/lib/i18n/dictionary";
import { formatDetailedDate } from "@/lib/utils";
import type { OverviewData } from "@/actions/meals";

// Defer Recharts so the page can paint and hydrate before its heavy chunk arrives.
const WeeklyChart = dynamic(
  () => import("@/components/dashboard/WeeklyChart").then((m) => m.WeeklyChart),
  { ssr: false, loading: () => <Skeleton className="h-48 rounded-2xl" /> }
);
const ChartMonthly = dynamic(
  () => import("@/components/dashboard/MonthlyChart").then((m) => m.ChartMonthly),
  { ssr: false, loading: () => <Skeleton className="h-48 rounded-2xl" /> }
);

export function DashboardContent({
  overview,
  selectedDate,
  today,
}: {
  overview: OverviewData | null;
  selectedDate: string;
  today: string;
}) {
  const { t, locale } = useLocale();
  const weekly = overview?.weekly ?? null;
  const monthly = overview?.monthly ?? null;
  const weeklyRange = weekly && weekly.days.length > 0
    ? { from: weekly.days[0].date, to: weekly.days[weekly.days.length - 1].date }
    : null;
  const monthlyRange = monthly && monthly.weeks.length > 0
    ? { from: monthly.weeks[0].weekStart, to: monthly.weeks[monthly.weeks.length - 1].weekEnd }
    : null;
  const selectedEntry = weekly?.days.find((day) => day.date === selectedDate);
  const macroRows = weekly
    ? [
        { label: t("calories"), value: selectedEntry?.calories ?? 0, goal: weekly.goals.calories },
        { label: t("protein"), value: selectedEntry?.protein ?? 0, goal: Number(weekly.goals.protein), unit: t("gramUnit") },
        { label: t("carbs"), value: selectedEntry?.carbs ?? 0, goal: Number(weekly.goals.carbs), unit: t("gramUnit") },
        { label: t("fat"), value: selectedEntry?.fat ?? 0, goal: Number(weekly.goals.fat), unit: t("gramUnit") },
      ]
    : [];

  return (
    <main className="flex-1 bg-background">
      <div className="mx-auto flex w-full max-w-md flex-col gap-5 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <h1 className="sr-only">{t("dashboard")}</h1>

        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">
            {selectedDate === today ? t("today") : formatDetailedDate(selectedDate, locale)}
          </h2>
          {weekly ? (
            <div data-tour="daily-stats" className="grid grid-cols-2 gap-3">
              {macroRows.map((row) => <StatSquare key={row.label} {...row} />)}
            </div>
          ) : (
            <p className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              {t("unableTodayStats")}
            </p>
          )}
        </section>

        <section data-tour="weekly-chart" className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-muted-foreground">{t("thisWeek")}</h2>
            {weekly && <Badge variant="outline" className="text-xs">{t("avgKcalDay", { n: weekly.average.calories })}</Badge>}
          </div>
          {weekly ? (
            weeklyRange ? (
              <Link
                href={`/meals?from=${weeklyRange.from}&to=${weeklyRange.to}`}
                prefetch={false}
                aria-label={t("weeklyMeals")}
                className="block rounded-2xl focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <WeeklyChart days={weekly.days} goalCalories={weekly.goals.calories} />
              </Link>
            ) : (
              <WeeklyChart days={weekly.days} goalCalories={weekly.goals.calories} />
            )
          ) : (
            <p className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              {t("unableWeeklyStats")}
            </p>
          )}
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">{t("thisMonth")}</h2>
          {monthly ? (
            monthlyRange ? (
              <Link
                href={`/meals?from=${monthlyRange.from}&to=${monthlyRange.to}`}
                prefetch={false}
                aria-label={t("monthlyMeals")}
                className="block rounded-2xl focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <ChartMonthly weeks={monthly.weeks} />
              </Link>
            ) : (
              <ChartMonthly weeks={monthly.weeks} />
            )
          ) : (
            <p className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
              {t("unableMonthlyStats")}
            </p>
          )}
        </section>
      </div>
    </main>
  );
}

function StatSquare({ label, value, goal, unit = "" }: { label: string; value: number; goal: number; unit?: string }) {
  const { locale } = useLocale();
  return (
    <div className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-4">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-lg font-bold tabular-nums text-foreground">
        {localizeDigits(value, locale)}{unit}<span className="ms-1 text-sm font-normal tabular-nums text-muted-foreground">/ {localizeDigits(goal, locale)}{unit}</span>
      </span>
    </div>
  );
}
