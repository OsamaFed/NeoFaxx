import { RecipeBuilder } from "@/components/recipes/RecipeBuilder";
import { requireGoals } from "@/lib/server/requireGoals";
import { getSelectedDate, getTodayDateString } from "@/lib/server/session";
import { getLocalDateString, isDateString } from "@/lib/utils";

export default async function NewRecipePage({ searchParams }: {
  searchParams: Promise<{ date?: string }>;
}) {
  await requireGoals();
  const [{ date }, today] = await Promise.all([searchParams, getTodayDateString(getLocalDateString)]);
  const selectedDate = await getSelectedDate(today);
  const requestedDate = isDateString(date) ? date : selectedDate;
  const targetDate = isDateString(requestedDate) && requestedDate <= today ? requestedDate : today;

  return (
    <main className="flex-1 bg-background p-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto w-full max-w-md">
        <RecipeBuilder targetDate={targetDate} today={today} />
      </div>
    </main>
  );
}
