"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { Button } from "@/components/ui/button";
import { useLocale } from "@/components/providers/LocaleProvider";
import { EASE_OUT } from "@/lib/ease";
import { TOUR_STEPS, isTourPath, tourStepForPath } from "@/lib/tour/steps";
import {
  getServerTourDoneSnapshot,
  getServerTourStepSnapshot,
  getTourDoneSnapshot,
  getTourPathStep,
  getTourStepSnapshot,
  markTourDone,
  setTourPathStep,
  setTourStep,
  subscribeToTour,
} from "@/lib/tour/storage";

type Box = { top: number; left: number; width: number; height: number; bottom: number };
type Anchor<T> = { key: string; value: T };

// Keep mounted in the app layout so tour state survives route changes.
export function Tour({ userId }: { userId: string | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const { t, locale } = useLocale();
  const reduce = useReducedMotion();

  // External-store snapshots keep hydration consistent and react to cross-tab writes.
  const done = useSyncExternalStore(
    subscribeToTour,
    useCallback(() => getTourDoneSnapshot(userId), [userId]),
    getServerTourDoneSnapshot
  );
  const storedStep = useSyncExternalStore(
    subscribeToTour,
    useCallback(() => getTourStepSnapshot(userId), [userId]),
    getServerTourStepSnapshot
  );

  const [found, setFound] = useState<Anchor<HTMLElement> | null>(null);
  const [measured, setMeasured] = useState<Anchor<Box> | null>(null);
  const [cardSize, setCardSize] = useState({ width: 336, height: 180 });

  const [pendingPath, setPendingPath] = useState<string | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const navigating = useRef(false);

  // While our own router.push is in flight, keep the stored step even though
  // pathname still points at the old page. Otherwise adopt the step belonging
  // to the page the user is actually looking at (e.g. after browser back).
  const stepIndex = Math.min(Math.max(storedStep, 0), TOUR_STEPS.length - 1);
  let visibleIndex = stepIndex;
  if (pendingPath === null && TOUR_STEPS[stepIndex].path !== pathname && isTourPath(pathname)) {
    const match = getTourPathStep(userId, pathname) ?? tourStepForPath(pathname);
    if (match >= 0) visibleIndex = match;
  }

  const step = TOUR_STEPS[visibleIndex];
  const active = !done && isTourPath(pathname) && step.path === pathname;
  // Keying the anchor to its step prevents one frame of the previous step's
  // spotlight when the target changes.
  const anchorKey = `${pathname}|${step.target}`;
  const target = active && found?.key === anchorKey ? found.value : null;
  const box = target && measured?.key === anchorKey ? measured.value : null;

  useEffect(() => {
    navigating.current = false;
  }, [pathname]);

  useEffect(() => {
    if (!active) return;
    for (const path of new Set(TOUR_STEPS.map((step) => step.path))) {
      router.prefetch(path);
    }
  }, [active, router]);

  // The pending flag is only needed until the new route lands. Clearing it on
  // the next frame keeps the state update out of the effect body.
  useEffect(() => {
    if (pendingPath !== pathname) return;
    const frame = requestAnimationFrame(() => setPendingPath(null));
    return () => cancelAnimationFrame(frame);
  }, [pathname, pendingPath]);

  // Dynamic charts may mount late; if the anchor never arrives, keep navigation usable.
  useEffect(() => {
    if (!active) return;
    const selector = `[data-tour="${step.target}"]`;
    let frame = 0;
    let settled = false;
    function find() {
      const element = document.querySelector<HTMLElement>(selector);
      if (element && element.getBoundingClientRect().width > 0) {
        settled = true;
        setFound({ key: anchorKey, value: element });
      }
    }
    // React to the anchor appearing (dynamic charts, skeleton -> content)
    // instead of polling the DOM on every animation frame.
    function schedule() {
      if (frame || settled) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        find();
      });
    }
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, { childList: true, subtree: true });
    schedule();
    const timeout = window.setTimeout(() => {
      if (!settled) setFound(null);
    }, 2000);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.clearTimeout(timeout);
    };
  }, [active, anchorKey, step.target]);

  useEffect(() => {
    if (!target) return;
    let frame = 0;
    function measure() {
      // Scroll and ResizeObserver can fire several times per frame; one state
      // update per frame keeps the overlay from re-rendering on every event.
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const rect = target!.getBoundingClientRect();
        setMeasured({
          key: anchorKey,
          value: {
            top: rect.top,
            left: rect.left,
            width: rect.width,
            height: rect.height,
            bottom: rect.bottom,
          },
        });
      });
    }
    measure();
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
      observer.disconnect();
    };
  }, [target, anchorKey]);

  useEffect(() => {
    const card = cardRef.current;
    if (!card) return;
    function measure() {
      setCardSize({ width: card!.offsetWidth, height: card!.offsetHeight });
    }
    const frame = requestAnimationFrame(measure);
    const observer = new ResizeObserver(measure);
    observer.observe(card);
    // Even without an anchor the card is positioned from window dimensions;
    // a resize must re-render it, otherwise it stays at stale coordinates.
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [active, visibleIndex]);

  useEffect(() => {
    if (active) cardRef.current?.focus();
  }, [active, visibleIndex]);

  const finish = useCallback(() => {
    markTourDone(userId);
  }, [userId]);

  const goTo = useCallback(
    (index: number) => {
      if (navigating.current) return;
      if (index < 0 || index >= TOUR_STEPS.length) {
        finish();
        return;
      }
      const next = TOUR_STEPS[index];
      setTourStep(userId, index);
      setTourPathStep(userId, next.path, index);
      if (next.path !== pathname) {
        navigating.current = true;
        setPendingPath(next.path);
        router.push(next.path);
      }
    },
    [finish, pathname, router, userId]
  );

  const goNext = useCallback(() => goTo(visibleIndex + 1), [goTo, visibleIndex]);
  const goBack = useCallback(() => {
    if (visibleIndex > 0) goTo(visibleIndex - 1);
  }, [goTo, visibleIndex]);

  useEffect(() => {
    if (!active) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        finish();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (locale === "ar") goBack();
        else goNext();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (locale === "ar") goNext();
        else goBack();
      } else if (event.key === "Tab") {
        // The card owns the keyboard while the tour is shown. The dialog
        // itself holds focus when a step appears, so it is the first boundary
        // for Shift+Tab, not just the first button.
        const card = cardRef.current;
        const buttons = card?.querySelectorAll<HTMLButtonElement>("button:not([disabled])");
        if (!card || !buttons?.length) return;
        const first = buttons[0];
        const last = buttons[buttons.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === card)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, finish, goBack, goNext, locale]);

  if (!active) return null;

  const gap = 12;
  const margin = 12;
  const viewportWidth = window.innerWidth;
  const viewportHeight = window.innerHeight;
  const width = Math.min(336, viewportWidth - margin * 2);
  let left: number;
  let top: number;
  if (box) {
    left = box.left + box.width / 2 - width / 2;
    left = Math.max(margin, Math.min(left, viewportWidth - width - margin));
    top = step.placement === "top" ? box.top - gap - cardSize.height : box.bottom + gap;
    if (top < margin) top = box.bottom + gap;
    if (top + cardSize.height > viewportHeight - margin) {
      top = Math.max(margin, box.top - gap - cardSize.height);
    }
  } else {
    left = Math.max(margin, (viewportWidth - width) / 2);
    top = Math.max(margin, viewportHeight - cardSize.height - 24);
  }

  return (
    <div className="fixed inset-0 z-50" data-tour-overlay="">
      {box ? (
        <motion.div
          aria-hidden
          layout={reduce ? false : true}
          className="pointer-events-none fixed rounded-2xl ring-2 ring-primary/80 will-change-transform"
          style={{
            left: box.left - 4,
            top: box.top - 4,
            width: box.width + 8,
            height: box.height + 8,
            boxShadow: "0 0 0 9999px rgb(0 0 0 / 0.6)",
          }}
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{
            opacity: { duration: 0.2, ease: EASE_OUT },
            layout: { duration: 0.3, ease: EASE_OUT },
          }}
        />
      ) : (
        <div aria-hidden className="absolute inset-0 bg-black/60" />
      )}

      <motion.div
        ref={cardRef}
        layout={reduce ? false : "position"}
        role="dialog"
        aria-modal="true"
        aria-labelledby="neofax-tour-title"
        aria-describedby="neofax-tour-body"
        tabIndex={-1}
        className="fixed w-[min(21rem,calc(100vw-1.5rem))] rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-2xl outline-none"
        style={{ left, top, width }}
        initial={reduce ? false : { opacity: 0, y: step.placement === "top" ? 8 : -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          opacity: { duration: 0.2, ease: EASE_OUT },
          y: { duration: 0.24, ease: EASE_OUT },
          layout: { duration: 0.3, ease: EASE_OUT },
        }}
      >
        <p className="text-xs font-medium text-muted-foreground">
          {t("tourStepOf", { n: visibleIndex + 1, total: TOUR_STEPS.length })}
        </p>
        <h2 id="neofax-tour-title" className="mt-1 text-base font-semibold">
          {t(step.titleKey)}
        </h2>
        <p id="neofax-tour-body" className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {t(step.bodyKey)}
        </p>

        <div className="mt-4 flex items-center justify-between gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={finish}>
            {t("tourSkip")}
          </Button>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={visibleIndex === 0}
              onClick={goBack}
            >
              {t("tourBack")}
            </Button>
            <Button type="button" size="sm" onClick={goNext}>
              {visibleIndex === TOUR_STEPS.length - 1 ? t("tourDone") : t("tourNext")}
            </Button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
