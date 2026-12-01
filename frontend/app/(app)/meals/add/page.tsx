import { AddMealSheet } from "@/components/meals/AddMealSheet";
import { requireGoals } from "@/lib/server/requireGoals";
import { getLocalDateString, isDateString } from "@/lib/utils";
import { getSelectedDate, getTodayDateString } from "@/lib/server/session";
import { getLocale } from "@/lib/i18n/locale";
import { t } from "@/lib/i18n/dictionary";

type Mode = "quick" | "manual" | "barcode" | "photo";

export default async function AddMealPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; date?: string }>;
}) {
  await requireGoals();
  const [{ mode, date }, today, locale] = await Promise.all([
    searchParams,
    getTodayDateString(getLocalDateString),
    getLocale(),
  ]);
  const selectedDate = await getSelectedDate(today);
  const initialMode: Mode =
    mode === "quick" || mode === "barcode" || mode === "photo" ? mode : "manual";

  // The link from the add sheet carries the day; a direct visit falls back to
  // the global selection so the form never silently targets today instead.
  const requestedDate = isDateString(date) ? date : selectedDate;
  const validDate =
    isDateString(requestedDate) && requestedDate <= today ? requestedDate : today;

  return (
    <main className="flex-1 bg-background p-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <div className="mx-auto w-full max-w-md">
        <h1 className="sr-only">{t(locale, "addMeal")}</h1>
        <AddMealSheet initialMode={initialMode} targetDate={validDate} />
      </div>
    </main>
  );
}
