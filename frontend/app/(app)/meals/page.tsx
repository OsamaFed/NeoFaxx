import { getDayData, getMealsRange } from "@/actions/meals";
import { getSelectedDate, getTodayDateString } from "@/lib/server/session";
import { getLocalDateString, isDateString } from "@/lib/utils";
import { requireGoals } from "@/lib/server/requireGoals";
import { MealsContent } from "@/components/meals/MealsContent";
import { MealsRangeContent } from "@/components/meals/MealsRangeContent";

export default async function MealsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; from?: string; to?: string }>;
}) {
  const [{ date, from, to }, today] = await Promise.all([
    searchParams,
    getTodayDateString(getLocalDateString),
  ]);

  if (isDateString(from) && isDateString(to) && from <= to && to <= today) {
    const [meals] = await Promise.all([getMealsRange(from, to), requireGoals()]);
    return <MealsRangeContent startDate={from} endDate={to} meals={meals} />;
  }

  const selectedDate = await getSelectedDate(today);
  // URL overrides the shared day, which expires at midnight (lib/date/selectedDate.ts).
  // Clamp future dates: they have no meals and would allow endless forward navigation.
  const requestedDate = isDateString(date) ? date : selectedDate;
  const targetDate = isDateString(requestedDate) && requestedDate <= today ? requestedDate : today;
  const [dayData] = await Promise.all([getDayData(targetDate), requireGoals()]);
  return <MealsContent targetDate={targetDate} dayData={dayData} />;
}
