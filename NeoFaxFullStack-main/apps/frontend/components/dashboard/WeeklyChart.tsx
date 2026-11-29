"use client";

import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis } from "recharts";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { useLocale } from "@/components/providers/LocaleProvider";

export function WeeklyChart({
  days,
  goalCalories,
}: {
  days: { date: string; calories: number; goalMet: boolean }[];
  goalCalories: number;
}) {
  const { locale, t } = useLocale();
  const chartConfig = { calories: { label: t("calories"), color: "var(--foreground)" } } satisfies ChartConfig;
  const data = days.map((d) => ({
    day: new Date(`${d.date}T00:00:00`).toLocaleDateString(
      locale === "ar" ? "ar-u-nu-arab" : `${locale}-u-nu-latn`,
      { weekday: "short" },
    ),
    calories: d.calories,
  }));

  return (
    <ChartContainer config={chartConfig} className="h-48 w-full rounded-2xl border border-border bg-card p-4">
      <AreaChart data={data} margin={{ left: 0, right: 0, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <ReferenceLine y={goalCalories} strokeDasharray="4 4" stroke="var(--muted-foreground)" />
        <Area
          dataKey="calories"
          type="monotone"
          fill="var(--color-calories)"
          fillOpacity={0.15}
          stroke="var(--color-calories)"
          strokeWidth={2}
        />
      </AreaChart>
    </ChartContainer>
  );
}
