"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Zap, PenLine, ScanBarcode, Camera, CookingPot } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useLocale } from "@/components/providers/LocaleProvider";
import { useSelectedDate } from "@/components/providers/SelectedDateProvider";
import { isDateString } from "@/lib/utils";

export function AddOptionsSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useLocale();
  // The sheet is global (BottomNav), so the add target comes from the day the
  // current screen is actually showing. For /meals that is the URL's `?date=`
  // (authoritative even before the provider sync effect runs); for every other
  // tab it is the shared selected day. A range view has no single day, so new
  // meals go to today.
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { selectedDate, today } = useSelectedDate();

  const urlDate = searchParams.get("date");
  const isMealsRoute = pathname === "/meals" || pathname.startsWith("/meals/");
  const isRangeView = searchParams.has("from") || searchParams.has("to");
  const targetDate = isMealsRoute && isDateString(urlDate)
    ? urlDate
    : isRangeView
      ? today
      : selectedDate;

  const options = [
    { mode: "quick", label: t("quickAdd"), icon: Zap, desc: t("quickAddDesc") },
    { mode: "manual", label: t("manualAdd"), icon: PenLine, desc: t("manualAddDesc") },
    { mode: "barcode", label: t("barcodeScan"), icon: ScanBarcode, desc: t("barcodeScanDesc") },
    { mode: "photo", label: t("nutritionLabel"), icon: Camera, desc: t("nutritionLabelDesc") },
    { mode: "recipe", label: t("buildMeal"), icon: CookingPot, desc: t("buildMealDescription") },
  ] as const;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="border-border bg-card">
        <SheetHeader>
          <SheetTitle className="text-foreground">{t("addMeal")}</SheetTitle>
        </SheetHeader>

        <div className="flex flex-col gap-2 px-4 pb-6">
          {options.map(({ mode, label, icon: Icon, desc }) => (
            <Link
              key={mode}
              href={mode === "recipe" ? `/recipes/new?date=${targetDate}` : `/meals/add?mode=${mode}&date=${targetDate}`}
              onClick={() => onOpenChange(false)}
              className="flex items-center gap-3 rounded-xl border border-border bg-background p-3 active:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted">
                <Icon className="h-5 w-5 text-foreground" />
              </div>
              <div className="flex flex-col">
                <span className="font-medium text-foreground">{label}</span>
                <span className="text-xs text-muted-foreground">{desc}</span>
              </div>
            </Link>
          ))}
        </div>
      </SheetContent>
    </Sheet>
  );
}
