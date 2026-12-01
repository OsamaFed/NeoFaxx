"use client"

import { Area, AreaChart, CartesianGrid, XAxis } from "recharts"
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart"
import { useLocale } from "@/components/providers/LocaleProvider"

export function ChartMonthly({
  weeks,
}: {
  weeks: { weekStart: string; weekEnd: string; avgCalories: number }[]
}) {
  const { locale, t } = useLocale()
  const chartConfig = { avgCalories: { label: t("avgCalories"), color: "var(--foreground)" } } satisfies ChartConfig
  const data = weeks.map((w) => ({
    week: new Date(`${w.weekStart}T00:00:00`).toLocaleDateString(
      locale === "ar" ? "ar-u-nu-arab" : `${locale}-u-nu-latn`,
      {
        month: "short",
        day: "numeric",
      },
    ),
    avgCalories: w.avgCalories,
  }))

  return (
    <ChartContainer config={chartConfig} className="h-48 w-full rounded-2xl border border-border bg-card p-4">
      <AreaChart data={data} margin={{ left: 0, right: 0, top: 8, bottom: 0 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis dataKey="week" tickLine={false} axisLine={false} tickMargin={8} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Area
          dataKey="avgCalories"
          type="monotone"
          fill="var(--color-avgCalories)"
          fillOpacity={0.15}
          stroke="var(--color-avgCalories)"
          strokeWidth={2}
        />
      </AreaChart>
    </ChartContainer>
  )
}
