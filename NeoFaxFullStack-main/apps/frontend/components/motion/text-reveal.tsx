"use client";
// beui.dev/components/motion/text-animation

import { motion, type Transition, useInView, useReducedMotion } from "motion/react";
import { useRef, type ElementType, type ReactNode } from "react";
import { EASE_OUT } from "@/lib/ease";
import { cn } from "@/lib/utils";

type SplitMode = "word" | "char";

export interface TextRevealProps {
  text: string | string[];
  as?: ElementType;
  className?: string;
  split?: SplitMode;
  stagger?: number;
  delay?: number;
  blur?: number;
  yOffset?: string | number;
  spring?: { stiffness?: number; damping?: number; mass?: number };
  once?: boolean;
  whileInView?: boolean;
  children?: ReactNode;
}

const DEFAULT_SPRING = { stiffness: 140, damping: 26, mass: 1.2 };

type WordGroup = { text: string; trailing: string };

// Preserve trailing whitespace and standalone whitespace groups in both animation modes.
function toWordGroups(line: string): WordGroup[] {
  const chunks = line.match(/\S+\s*|\s+/g) ?? [];
  return chunks.map((chunk) => {
    const text = chunk.replace(/\s+$/, "");
    return { text, trailing: chunk.slice(text.length) };
  });
}

function groupCharCount(group: WordGroup) {
  return Array.from(group.text + group.trailing).length;
}

export function TextReveal({
  text,
  as: Comp = "span",
  className,
  split = "word",
  stagger = 0.09,
  delay = 0,
  blur = 12,
  yOffset = "40%",
  spring,
  once = true,
  whileInView = false,
  children,
}: TextRevealProps) {
  const ref = useRef<HTMLElement>(null);
  const inView = useInView(ref, { once, amount: 0.4 });
  const reduce = useReducedMotion();
  const shouldAnimate = whileInView ? inView : true;

  const lines = Array.isArray(text) ? text : [text];
  const s = { ...DEFAULT_SPRING, ...spring };

  // Global stagger position per line, folded once so nothing is reassigned
  // during render. Unit count is words in word mode, characters in char mode.
  const layout = lines.reduce<
    { key: string; groups: WordGroup[]; offset: number }[]
  >((acc, line, lineIndex) => {
    const groups = toWordGroups(line);
    const previous = acc[acc.length - 1];
    const previousUnits =
      previous === undefined
        ? 0
        : split === "char"
          ? previous.groups.reduce((n, group) => n + groupCharCount(group), 0)
          : previous.groups.length;
    acc.push({
      key: `${line}-${lineIndex}`,
      groups,
      offset: (previous?.offset ?? 0) + previousUnits,
    });
    return acc;
  }, []);

  const renderUnit = (unit: string, index: number) => {
    const d = delay + index * stagger;
    const initial = reduce
      ? { opacity: 0 }
      : { y: yOffset, opacity: 0, filter: `blur(${blur}px)` };
    const animate = shouldAnimate
      ? reduce
        ? { opacity: 1 }
        : { y: 0, opacity: 1, filter: "blur(0px)" }
      : initial;
    const transition: Transition = reduce
      ? { opacity: { duration: 0.25, ease: EASE_OUT, delay: d * 0.3 } }
      : {
          y: { type: "spring" as const, ...s, delay: d },
          opacity: { duration: 0.7, ease: EASE_OUT, delay: d },
          filter: { duration: 0.9, ease: EASE_OUT, delay: d },
        };
    return (
      <motion.span
        key={`${unit}-${index}`}
        initial={initial}
        animate={animate}
        transition={transition}
        // `whitespace-pre` is load-bearing: a unit's trailing space is
        // inside an inline-block and would otherwise collapse to zero
        // width, running every word together.
        className="inline-block whitespace-pre will-change-transform"
      >
        {unit}
      </motion.span>
    );
  };

  return (
    <Comp ref={ref} className={cn("block", className)}>
      {layout.map(({ key, groups, offset }) => {
        // Group letters with their word and trailing space to prevent mid-word wrapping.
        const charPrefixes = groups.reduce<number[]>((acc, group) => {
          const previous = acc[acc.length - 1] ?? 0;
          acc.push(previous + groupCharCount(group));
          return acc;
        }, []);
        return (
          <span key={key} className="block">
            {groups.map((group, groupIndex) => {
              const whole = group.text + group.trailing;
              if (split !== "char") return renderUnit(whole, offset + groupIndex);
              return (
                <span key={whole} className="inline-block whitespace-pre">
                  {Array.from(whole).map((char, charIndex) =>
                    renderUnit(
                      char,
                      offset + (charPrefixes[groupIndex] ?? 0) + charIndex,
                    ),
                  )}
                </span>
              );
            })}
          </span>
        );
      })}
      {children}
    </Comp>
  );
}
