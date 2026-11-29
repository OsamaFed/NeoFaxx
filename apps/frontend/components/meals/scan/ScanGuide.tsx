"use client";

import { Focus, Frame, Lightbulb, Scan, X, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/providers/LocaleProvider";
import { EASE_OUT } from "@/lib/ease";

const LIST_VARIANTS = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};

const ROW_VARIANTS = {
  hidden: { opacity: 0, y: 6 },
  show: { opacity: 1, y: 0, transition: { duration: 0.3, ease: EASE_OUT } },
};

export function ScanGuide({ open, onClose }: { open: boolean; onClose?: () => void }) {
  const { t } = useLocale();
  const reduce = useReducedMotion();

  const tips: { icon: LucideIcon; text: string }[] = [
    { icon: Frame, text: t("scanGuideFrameTip") },
    { icon: Scan, text: t("scanGuideLevelTip") },
    { icon: Lightbulb, text: t("scanGuideLightTip") },
    { icon: Focus, text: t("scanGuideFocusTip") },
  ];

  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          key="scan-guide"
          initial={reduce ? false : { opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={reduce ? undefined : { opacity: 0, height: 0 }}
          transition={{ duration: 0.35, ease: EASE_OUT }}
          className="overflow-hidden rounded-xl border border-border bg-background"
        >
          <div className="flex items-start justify-between gap-2 px-3 pt-3">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-foreground">{t("howToScan")}</span>
              <span className="text-xs leading-relaxed text-muted-foreground">{t("scanGuideSubtitle")}</span>
            </div>
            {onClose && (
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="text-muted-foreground"
                onClick={onClose}
                aria-label={t("close")}
              >
                <X className="size-4" />
              </Button>
            )}
          </div>

          <motion.ul
            initial={reduce ? false : "hidden"}
            animate="show"
            variants={LIST_VARIANTS}
            className="flex flex-col gap-2 px-3 pb-3 pt-2"
          >
            {tips.map(({ icon: Icon, text }) => (
              <motion.li
                key={text}
                variants={reduce ? undefined : ROW_VARIANTS}
                className="flex items-start gap-3"
              >
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted">
                  <Icon className="size-3.5 text-foreground" />
                </span>
                <span className="text-[13px] leading-relaxed text-foreground">{text}</span>
              </motion.li>
            ))}
          </motion.ul>
        </motion.div>
      )}
    </AnimatePresence>
  );
}