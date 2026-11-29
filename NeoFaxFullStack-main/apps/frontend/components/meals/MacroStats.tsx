"use client";

import { useState } from "react";
import { Droplet, Drumstick, Wheat } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localizeDigits } from "@/lib/i18n/dictionary";

type MacroStat = { label: string; consumed: number; goal: number };

const RING_STROKE = "var(--foreground)";

const ICON_BY_KEY = {
  protein: Drumstick,
  carbs: Wheat,
  fat: Droplet,
} as const;

function MacroCard({ macroKey, consumed, goal }: { macroKey: "protein" | "carbs" | "fat"; consumed: number; goal: number }) {
  const { t, locale } = useLocale();
  const [mode, setMode] = useState<"eaten" | "left">("eaten");
  const numericGoal = Number(goal);
  const left = Math.max(numericGoal - consumed, 0);
  const displayValue = mode === "eaten" ? consumed : left;

  const pct = numericGoal > 0 ? Math.min(consumed / numericGoal, 1) : 0;
  const radius = 24;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct);
  const Icon = ICON_BY_KEY[macroKey];
  const labelKey = macroKey === "protein" ? "protein" : macroKey === "carbs" ? "carbs" : "fat";
  const modeLabel = mode === "eaten" ? t("eaten") : t("left");

  return (
    <button
      type="button"
      onClick={() => setMode((m) => (m === "eaten" ? "left" : "eaten"))}
      aria-label={`${t(labelKey)} ${modeLabel}: ${localizeDigits(displayValue, locale)}${t("gramUnit")} / ${localizeDigits(numericGoal, locale)}${t("gramUnit")}`}
      className="flex flex-col gap-1 rounded-2xl border border-border bg-card p-4 text-start transition-opacity active:opacity-80 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="flex flex-col leading-tight">
        <span className="text-lg font-bold tabular-nums text-foreground">{localizeDigits(displayValue, locale)}{t("gramUnit")}</span>
        <span className="text-sm font-normal tabular-nums text-muted-foreground">/ {localizeDigits(numericGoal, locale)}{t("gramUnit")}</span>
      </div>
      <p className="text-xs text-muted-foreground">
        {t(labelKey)} {modeLabel}
      </p>
      <div className="relative mx-auto mt-2 flex h-16 w-16 items-center justify-center">
        <svg width="64" height="64" viewBox="0 0 64 64" className="absolute inset-0">
          <circle cx="32" cy="32" r={radius} strokeWidth="6" className="fill-none stroke-border" />
          <circle
            cx="32"
            cy="32"
            r={radius}
            strokeWidth="6"
            strokeLinecap="round"
            stroke={RING_STROKE}
            className="fill-none transition-[stroke-dashoffset] duration-500"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            transform="rotate(-90 32 32)"
          />
        </svg>
        <Icon aria-hidden="true" className="size-5 text-muted-foreground" />
      </div>
    </button>
  );
}

export function MacroStats({
  protein,
  carbs,
  fat,
}: {
  protein: MacroStat;
  carbs: MacroStat;
  fat: MacroStat;
}) {
  return (
    <div className="grid grid-cols-3 gap-3">
      <MacroCard macroKey="protein" consumed={protein.consumed} goal={protein.goal} />
      <MacroCard macroKey="carbs" consumed={carbs.consumed} goal={carbs.goal} />
      <MacroCard macroKey="fat" consumed={fat.consumed} goal={fat.goal} />
    </div>
  );
}
