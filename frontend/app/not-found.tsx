"use client";

import Link from "next/link";
import { useLocale } from "@/components/providers/LocaleProvider";

export default function NotFoundPage() {
  const { t } = useLocale();
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-bold text-foreground">{t("pageNotFound")}</h1>
      <Link href="/" className="text-sm text-muted-foreground underline">
        {t("backToDashboard")}
      </Link>
    </div>
  );
}
