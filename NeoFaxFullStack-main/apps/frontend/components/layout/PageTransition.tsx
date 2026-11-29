"use client";

import { useEffect, useRef } from "react";
import { useAnimate, useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { EASE_OUT } from "@/lib/ease";

// Do not key by pathname: opacity animation keeps pages and charts mounted.
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const lastPath = useRef(pathname);

  useEffect(() => {
    // The first render is not a navigation, and StrictMode can run this twice.
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (reduce || !scope.current) return;
    const controls = animate(scope.current, { opacity: [0.85, 1] }, {
      duration: 0.16,
      ease: EASE_OUT,
    });
    return () => controls.stop();
  }, [pathname, animate, reduce, scope]);

  return (
    <div ref={scope} className="flex flex-1 flex-col">
      {children}
    </div>
  );
}
