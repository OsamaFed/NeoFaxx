"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";

const Toaster = dynamic(() => import("@/components/ui/toast").then((module) => module.Toaster));

export function RouteToaster() {
  const pathname = usePathname();
  // The landing page has no toast-producing actions. Keep the provider in the
  // root on other routes so notifications survive navigation (including logout).
  return pathname === "/" ? null : <Toaster />;
}
