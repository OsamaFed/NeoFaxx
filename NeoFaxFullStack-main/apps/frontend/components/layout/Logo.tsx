"use client";

import Image from "next/image";
import Link from "next/link";
import { useLocale } from "@/components/providers/LocaleProvider";
import { cn } from "@/lib/utils";

const heights = {
  sm: 32,
  // 40 matches the h-10 language/theme toggles in the headers.
  md: 40,
  lg: 64,
} as const;

type LogoSize = keyof typeof heights;

export function Logo({
  size = "md",
  href = "/",
  className,
}: {
  size?: LogoSize;
  href?: string;
  className?: string;
}) {
  const { t } = useLocale();
  const height = heights[size];

  return (
    <Link
      href={href}
      aria-label={t("appName")}
      className={cn(
        "inline-flex shrink-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        className,
      )}
    >
      <Image
        src="/logo-light.png"
        alt={t("appName")}
        width={600}
        height={536}
        sizes={`${Math.ceil(height * 600 / 536)}px`}
        priority
        style={{ height }}
        className="w-auto shrink-0 dark:hidden"
      />
      <Image
        src="/logo-dark.png"
        alt=""
        aria-hidden="true"
        width={573}
        height={510}
        sizes={`${Math.ceil(height * 573 / 510)}px`}
        priority
        style={{ height }}
        className="hidden w-auto shrink-0 dark:block"
      />
    </Link>
  );
}
