import { getMealHistory } from "@/actions/meals";
import { requireGoals } from "@/lib/server/requireGoals";
import { MealsHistoryContent } from "@/components/meals/MealsHistoryContent";

export default async function MealsHistoryPage() {
  await requireGoals();
  const page = await getMealHistory(null, 10);
  const meals = page?.meals ?? [];
  const nextCursor = page?.nextCursor ?? null;

  return <MealsHistoryContent initialMeals={meals} initialNextCursor={nextCursor} />;
}
