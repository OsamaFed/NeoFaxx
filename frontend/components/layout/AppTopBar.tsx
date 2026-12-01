"use client";

import { Suspense } from "react";
import { BackButton } from "@/components/layout/BackButton";
import { LanguageToggle } from "@/components/layout/LanguageToggle";
import { Logo } from "@/components/layout/Logo";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

export function AppTopBar({ isLoggedIn }: { isLoggedIn: boolean }) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 w-full max-w-md items-center justify-between px-4 md:h-20 md:max-w-2xl md:px-8 lg:max-w-4xl">
        <div className="flex min-w-0 items-center gap-1.5">
          <Suspense fallback={null}>
            <BackButton />
          </Suspense>
          <Logo href={isLoggedIn ? "/dashboard" : "/"} />
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
