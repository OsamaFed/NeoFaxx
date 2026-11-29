import type { TranslationKey } from "@/lib/i18n/dictionary";

export type TourPath = "/dashboard" | "/meals" | "/recipes";
export type TourPlacement = "top" | "bottom";

export type TourStep = {
  path: TourPath;
  /** Value of the `data-tour` attribute on the element to spotlight. */
  target: string;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
  placement: TourPlacement;
};

// Keep steps in sync with both dictionary locales and component data-tour anchors.
export const TOUR_STEPS: readonly TourStep[] = [
  {
    path: "/dashboard",
    target: "add-meal",
    titleKey: "tourAddMealTitle",
    bodyKey: "tourAddMealBody",
    placement: "top",
  },
  {
    path: "/meals",
    target: "day-picker",
    titleKey: "tourDayPickerTitle",
    bodyKey: "tourDayPickerBody",
    placement: "bottom",
  },
  {
    path: "/dashboard",
    target: "daily-stats",
    titleKey: "tourDailyStatsTitle",
    bodyKey: "tourDailyStatsBody",
    placement: "bottom",
  },
  {
    path: "/dashboard",
    target: "weekly-chart",
    titleKey: "tourWeeklyChartTitle",
    bodyKey: "tourWeeklyChartBody",
    placement: "top",
  },
  {
    path: "/recipes",
    target: "new-recipe",
    titleKey: "tourRecipesTitle",
    bodyKey: "tourRecipesBody",
    placement: "bottom",
  },
];

export const FIRST_TOUR_PATH: TourPath = "/dashboard";

export function isTourPath(pathname: string): pathname is TourPath {
  return TOUR_STEPS.some((step) => step.path === pathname);
}

export function tourStepForPath(pathname: string): number {
  return TOUR_STEPS.findIndex((step) => step.path === pathname);
}
