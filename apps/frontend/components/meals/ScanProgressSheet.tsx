"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useLocale } from "@/components/providers/LocaleProvider";
import { EASE_OUT } from "@/lib/ease";

const AI_STAGE_AFTER_MS = 4000;

const STAGE_VARIANTS = {
  initial: { opacity: 0, y: 12, filter: "blur(4px)" },
  show: { opacity: 1, y: 0, filter: "blur(0px)", transition: { duration: 0.3, ease: EASE_OUT } },
  exit: { opacity: 0, y: -12, filter: "blur(4px)", transition: { duration: 0.2, ease: EASE_OUT } },
};

function ScanStages({ open, reduce }: { open: boolean; reduce: boolean | null }) {
  const { t } = useLocale();
  const [stage, setStage] = useState<"ocr" | "ai">("ocr");

  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => setStage("ai"), AI_STAGE_AFTER_MS);
    return () => clearTimeout(id);
  }, [open]);

  return (
    <div role="status" aria-live="polite" className="flex flex-col items-center gap-1.5 text-center">
      <AnimatePresence mode="wait" initial={false}>
        <motion.p
          key={stage}
          initial={reduce ? false : "initial"}
          animate="show"
          exit={reduce ? undefined : "exit"}
          variants={STAGE_VARIANTS}
          className="text-base font-semibold text-foreground"
        >
          {stage === "ocr" ? t("scanStageText") : t("scanStageAi")}
        </motion.p>
      </AnimatePresence>
      <SheetDescription className="text-sm text-muted-foreground">
        {t("scanTakesTime")}
      </SheetDescription>
    </div>
  );
}

export function ScanProgressSheet({
  open,
  imageSrc,
  onOpenChange,
}: {
  open: boolean;
  imageSrc: string | null;
  onOpenChange?: (open: boolean) => void;
}) {
  const { t } = useLocale();
  const reduce = useReducedMotion();
  const handleOpenChange = onOpenChange ?? (() => {});

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="border-border bg-card pb-0"
      >
        <SheetTitle className="sr-only">{t("scanSheetTitle")}</SheetTitle>
        <div className="flex flex-col items-center gap-5 px-6 pb-8 pt-2">
          <div className="relative w-full max-w-[18rem] overflow-hidden rounded-2xl border border-border bg-muted shadow-sm">
            {imageSrc ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageSrc}
                alt=""
                aria-hidden
                className="aspect-[4/3] w-full object-cover brightness-90 grayscale"
              />
            ) : (
              <div className="aspect-[4/3] w-full bg-muted" />
            )}
            <motion.div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
              <motion.div
                className="absolute inset-x-0 h-12 -translate-y-1/2"
                style={reduce ? { top: "50%" } : undefined}
                initial={reduce ? false : { top: "4%" }}
                animate={reduce ? undefined : { top: ["4%", "96%"] }}
                transition={{
                  duration: 2.6,
                  repeat: Infinity,
                  repeatType: "reverse",
                  ease: "easeInOut",
                }}
              >
                <div className="absolute inset-x-0 top-1/2 h-12 -translate-y-1/2 bg-gradient-to-b from-transparent via-foreground/15 to-transparent" />
                <div className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-foreground/90" />
                <div className="absolute left-1/2 top-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-foreground" />
              </motion.div>
            </motion.div>
          </div>

          <ScanStages
            key={open ? "open" : "closed"}
            open={open}
            reduce={reduce}
          />
        </div>
      </SheetContent>
    </Sheet>
  );
}