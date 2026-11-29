import { getOverviewData } from "@/actions/meals";
import { getSelectedDate, getTodayDateString } from "@/lib/server/session";
import { getLocalDateString } from "@/lib/utils";
import { requireGoals } from "@/lib/server/requireGoals";
import { DashboardContent } from "@/components/dashboard/DashboardContent";

export default async function DashboardPage() {
  const today = await getTodayDateString(getLocalDateString);
  const storedSelectedDate = await getSelectedDate(today);
  const selectedDate =
    storedSelectedDate && storedSelectedDate <= today ? storedSelectedDate : today;

  const [overview] = await Promise.all([getOverviewData(selectedDate), requireGoals()]);
  return <DashboardContent overview={overview} selectedDate={selectedDate} today={today} />;
}
