"use client";

import { GoalsForm } from "@/components/goals/GoalsForm";
import { Card, CardContent } from "@/components/ui/card";
import { useLocale } from "@/components/providers/LocaleProvider";
import type { Goals } from "@/actions/goals";

export function GoalsPageContent({ goals }: { goals: Goals | null }) {
  const { t } = useLocale();

  return (
    <main className="flex-1 bg-background">
      <div className="mx-auto flex w-full max-w-md flex-col gap-5 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
        <header className="flex items-center gap-3 py-2">
          <h1 className="text-xl font-bold text-foreground">{t("goals")}</h1>
        </header>

        <Card>
          <CardContent>
            <GoalsForm goals={goals} />
          </CardContent>
        </Card>
      </div>
    </main>
  );
}
