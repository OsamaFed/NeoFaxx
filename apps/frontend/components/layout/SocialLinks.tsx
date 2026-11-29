"use client";

import { ArrowUpRight } from "lucide-react";
import { useLocale } from "@/components/providers/LocaleProvider";

export function SocialLinks({ showHandle = false }: { showHandle?: boolean }) {
  const { t } = useLocale();

  return (
    <nav aria-label={t("footerSocials")} className="flex flex-col items-start gap-3">
      {[
        { name: "X", href: "https://x.com/OsamaFed" },
        { name: "GitHub", href: "https://github.com/OsamaFed" },
      ].map(({ name, href }) => (
        <a
          key={name}
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          dir="ltr"
          className="inline-flex items-center gap-1 rounded-sm text-sm text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {name}{showHandle && <span>· @OsamaFed</span>}
          <ArrowUpRight aria-hidden="true" className="size-3.5" />
        </a>
      ))}
    </nav>
  );
}
