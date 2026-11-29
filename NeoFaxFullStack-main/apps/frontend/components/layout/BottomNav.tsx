"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { LayoutDashboard, UtensilsCrossed, User, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { AddOptionsSheet } from "@/components/meals/AddOptionsSheet";
import { useLocale } from "@/components/providers/LocaleProvider";
import { SPRING_PRESS, SPRING_SWAP } from "@/lib/ease";

const TABS = [
  { href: "/dashboard", key: "dashboard" as const, icon: LayoutDashboard },
  { href: "/meals", key: "meals" as const, icon: UtensilsCrossed },
  { href: "/account", key: "me" as const, icon: User },
];

export function BottomNav() {
  const pathname = usePathname();
  const [addOpen, setAddOpen] = useState(false);
  const { t } = useLocale();
  const reduce = useReducedMotion();

  const activeIndex = useMemo(() => {
    const i = TABS.findIndex(
      (tab) => pathname === tab.href || pathname.startsWith(`${tab.href}/`)
    );
    return i === -1 ? 0 : i;
  }, [pathname]);

  return (
    <>
      <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex w-full max-w-md items-center gap-2 rounded-2xl border border-border/60 bg-card/70 p-2 shadow-xl backdrop-blur-xl">
          <div className="relative grid flex-1 grid-cols-3 items-center">
            {TABS.map(({ href, key, icon: Icon }, index) => {
              const active = index === activeIndex;
              return (
                <Link
                  key={href}
                  href={href}
                  onNavigate={(event) => {
                    // Only suppress an identical destination, not a highlighted
                    // parent tab or a query/hash reset. Modified clicks still
                    // retain Link's native new-tab behavior.
                    if (window.location.pathname === href && !window.location.search && !window.location.hash) {
                      event.preventDefault();
                    }
                  }}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex min-h-11 flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-2 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active ? "text-foreground" : "text-muted-foreground"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="bottomnav-pill"
                      initial={false}
                      transition={reduce ? { duration: 0 } : SPRING_SWAP}
                      className="pointer-events-none absolute inset-0 rounded-xl bg-muted/80"
                    />
                  )}
                  <motion.div
                    className="relative z-10"
                    animate={{ scale: active ? 1.05 : 1, y: active ? -1 : 0 }}
                    whileTap={reduce ? undefined : { scale: 0.9 }}
                    transition={reduce ? { duration: 0 } : SPRING_PRESS}
                  >
                    <Icon className="h-5 w-5" />
                  </motion.div>
                  <AnimatePresence initial={false}>
                    {active && (
                      <motion.span
                        key="label"
                        initial={reduce ? false : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
                        transition={reduce ? { duration: 0 } : SPRING_SWAP}
                        className="relative z-10 text-xs font-medium whitespace-nowrap"
                      >
                        {t(key)}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </Link>
              );
            })}
          </div>

          <motion.button
            type="button"
            data-tour="add-meal"
            onClick={() => setAddOpen(true)}
            aria-label={t("addMealLabel")}
            whileTap={reduce ? undefined : { scale: 0.92 }}
            transition={reduce ? { duration: 0 } : SPRING_PRESS}
            className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-1 ring-primary/10"
          >
            <span
              aria-hidden
              className="pointer-events-none absolute inset-0 rounded-full bg-primary/40 opacity-60 blur-md"
            />
            <Plus className="relative h-6 w-6" />
          </motion.button>
        </div>
      </nav>

      <AddOptionsSheet open={addOpen} onOpenChange={setAddOpen} />
    </>
  );
}
