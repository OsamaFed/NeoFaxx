"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";
import { backHrefFor } from "@/lib/backTargets";

export function BackButton() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { t, locale } = useLocale();
  const isMealsRange = pathname === "/meals" && Boolean(searchParams.get("from") && searchParams.get("to"));

  const href = backHrefFor(pathname, isMealsRange);
  if (!href) return null;

  const BackIcon = locale === "ar" ? ArrowRight : ArrowLeft;

  return (
    <Link
      href={href}
      aria-label={t("back")}
      title={t("back")}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:bg-muted focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <BackIcon className="h-5 w-5" aria-hidden="true" />
    </Link>
  );
}
