"use client";

import { useState } from "react";
import { TriangleAlert, UtensilsCrossed } from "lucide-react";
import type { Meal } from "@/actions/meals";
import { MealDetailDrawer } from "@/components/meals/MealDetailDrawer";
import { MealWarningDialog } from "@/components/meals/MealWarningDialog";
import { useLocale } from "@/components/providers/LocaleProvider";
import { formatMealTime } from "@/lib/utils";

type Period = "Breakfast" | "Lunch" | "Dinner" | "Other";

function getPeriod(meal: Meal): Period {
  if (!meal.created_at) return "Other";
  const hour = new Date(meal.created_at).getHours();
  if (hour >= 4 && hour < 11) return "Breakfast";
  if (hour >= 11 && hour < 16) return "Lunch";
  if (hour >= 16 || hour < 4) return "Dinner";
  return "Other";
}

function formatTime(iso: string, locale: "en" | "ar") {
  return formatMealTime(iso, locale);
}

export function MealSection({ meals }: { meals: Meal[] }) {
  const { t } = useLocale();
  const [selectedMeal, setSelectedMeal] = useState<Meal | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [warningMeal, setWarningMeal] = useState<Meal | null>(null);

  function handleMealClick(meal: Meal) {
    setSelectedMeal(meal);
    setDrawerOpen(true);
  }

  function openMealForEdit(meal: Meal) {
    setWarningMeal(null);
    setSelectedMeal(meal);
    setDrawerOpen(true);
  }

  const PERIOD_TITLE: Record<Period, string> = {
    Breakfast: t("breakfast"),
    Lunch: t("lunch"),
    Dinner: t("dinner"),
    Other: t("snacksOther"),
  };

  if (meals.length === 0) {
    return (
      <p className="rounded-2xl border border-border bg-card p-6 text-center text-sm text-muted-foreground">
        {t("noMealsToday")}
      </p>
    );
  }

  const groups: Record<Period, Meal[]> = { Breakfast: [], Lunch: [], Dinner: [], Other: [] };
  for (const meal of meals) groups[getPeriod(meal)].push(meal);

  return (
    <>
      <div className="flex flex-col gap-5">
        {(["Breakfast", "Lunch", "Dinner", "Other"] as Period[])
          .filter((period) => groups[period].length > 0)
          .map((period) => (
            <div key={period} className="flex flex-col gap-2">
              <div className="flex items-center gap-3">
                <h2 className="whitespace-nowrap text-lg font-semibold text-foreground">
                  {PERIOD_TITLE[period]}
                </h2>
                <div className="h-px flex-1 bg-border" />
              </div>
              {groups[period].map((meal) => (
                <MealRow
                  key={meal.id}
                  meal={meal}
                  onClick={() => handleMealClick(meal)}
                  onWarningClick={() => setWarningMeal(meal)}
                />
              ))}
            </div>
          ))}
      </div>

      {/* Remounted per meal so edit mode, errors and the delete confirm
          never leak from one meal into another. */}
      <MealDetailDrawer
        key={selectedMeal?.id ?? "none"}
        meal={selectedMeal}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
      />

      <MealWarningDialog
        meal={warningMeal}
        open={warningMeal !== null}
        onOpenChange={(open) => { if (!open) setWarningMeal(null); }}
        onEdit={openMealForEdit}
      />
    </>
  );
}

function MealRow({
  meal,
  onClick,
  onWarningClick,
}: {
  meal: Meal;
  onClick: () => void;
  onWarningClick: () => void;
}) {
  const { t, locale } = useLocale();
  // Driven by the persisted status only, never by temporary form state, so it
  // survives navigation, reload and a new session.
  const showWarning = meal.validation_status === "warning";

  return (
    // The row button and the indicator are siblings: a button inside a button
    // is invalid HTML and breaks keyboard and screen-reader behaviour.
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={onClick}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-border bg-card p-3 text-start transition-colors active:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      >
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <UtensilsCrossed aria-hidden="true" className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline gap-2">
            <span className="truncate font-medium text-foreground">{meal.name}</span>
            {meal.created_at && (
              <span className="shrink-0 text-xs text-muted-foreground">{formatTime(meal.created_at, locale)}</span>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {t("kcalProtein", { cal: meal.calories, protein: meal.protein })}
          </p>
        </div>
      </button>
      {showWarning && (
        <button
          type="button"
          onClick={onWarningClick}
          aria-label={t("warningIndicatorLabel")}
          title={t("warningIndicatorLabel")}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <TriangleAlert aria-hidden="true" className="size-4" />
        </button>
      )}
    </div>
  );
}
