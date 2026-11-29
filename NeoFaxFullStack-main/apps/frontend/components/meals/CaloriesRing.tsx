"use client";

import { useState } from "react";
import { Flame } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";
import { localizeDigits } from "@/lib/i18n/dictionary";

const RING_STROKE = "var(--foreground)";

export function CaloriesRing({ consumed, goal }: { consumed: number; goal: number }) {
  const [mode, setMode] = useState<"eaten" | "left">("eaten");
  const { t, locale } = useLocale();

  const left = Math.max(goal - consumed, 0);
  const displayValue = mode === "eaten" ? consumed : left;
  const modeLabel = mode === "eaten" ? t("eaten") : t("left");
  const pct = goal > 0 ? Math.min(consumed / goal, 1) : 0;
  const radius = 85;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct);

  return (
    <button
      type="button"
      onClick={() => setMode((m) => (m === "eaten" ? "left" : "eaten"))}
      aria-label={`${t("calories")} ${modeLabel}: ${localizeDigits(displayValue, locale)} ${t("kcalUnit")} / ${localizeDigits(goal, locale)}`}
      className="w-full rounded-2xl border border-border bg-card p-6 text-start transition-opacity active:opacity-80 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div className="relative mx-auto flex h-52 w-52 items-center justify-center">
        <svg width="208" height="208" viewBox="0 0 208 208" className="absolute inset-0">
          <circle cx="104" cy="104" r={radius} strokeWidth="12" className="fill-none stroke-border" />
          <circle
            cx="104"
            cy="104"
            r={radius}
            strokeWidth="12"
            strokeLinecap="round"
            stroke={RING_STROKE}
            className="fill-none transition-[stroke-dashoffset] duration-500"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            transform="rotate(-90 104 104)"
          />
        </svg>
        <div className="flex flex-col items-center gap-1 text-center">
          <Flame aria-hidden="true" className="size-5 text-muted-foreground" />
          <p className="text-4xl font-bold tabular-nums text-foreground">{localizeDigits(displayValue, locale)}</p>
          <p className="text-sm text-muted-foreground">{modeLabel}</p>
          <p className="text-xs text-muted-foreground">{t("goal", { n: goal })}</p>
        </div>
      </div>
    </button>
  );
}
