"use client";

import { useCallback, useState } from "react";
import { MealsRangeContent } from "@/components/meals/MealsRangeContent";
import { getMealHistory, type Meal } from "@/actions/meals";
import { useLocale } from "@/components/providers/LocaleProvider";

// Calendar days per page; the backend caps requests at 31.
const HISTORY_PAGE_DAYS = 10;

export function MealsHistoryContent({
  initialMeals,
  initialNextCursor,
}: {
  initialMeals: Meal[];
  initialNextCursor: string | null;
}) {
  const { t } = useLocale();
  const [meals, setMeals] = useState<Meal[]>(initialMeals);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [loading, setLoading] = useState(false);

  const loadMore = useCallback(async () => {
    if (!nextCursor) return;
    setLoading(true);
    try {
      const page = await getMealHistory(nextCursor, HISTORY_PAGE_DAYS);
      if (page) {
        setMeals((prev) => [...prev, ...(page.meals ?? [])]);
        setNextCursor(page.nextCursor);
      }
    } finally {
      setLoading(false);
    }
  }, [nextCursor]);

  const hasMore = nextCursor !== null;

  return (
    <MealsRangeContent
      meals={meals}
      title={t("history")}
      emptyMessage={t("noMealsHistory")}
      newestFirst
      onLoadMore={loadMore}
      hasMore={hasMore}
      loading={loading}
    />
  );
}
