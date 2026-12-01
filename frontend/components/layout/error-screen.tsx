"use client";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

// Accept translated props: global-error replaces the root layout and has no LocaleProvider.
export function ErrorScreen({
  title,
  body,
  button,
  retry,
  className,
}: {
  title: string;
  body: string;
  button: string;
  retry: () => void;
  className?: string;
}) {
  return (
    <main className={cn("flex flex-1 items-center justify-center bg-background px-6 py-10", className)}>
      <div className="flex w-full max-w-sm flex-col items-start gap-9" role="alert">
        <div className="flex flex-col items-start gap-3">
          <h1 className="text-3xl font-semibold tracking-tight text-foreground text-balance">{title}</h1>
          <p className="font-serif-text text-base leading-relaxed text-muted-foreground">{body}</p>
        </div>
        <div className="flex w-full flex-col border-t border-border pt-6">
          <Button type="button" onClick={retry} className="h-11 w-full text-[0.95rem]">
            {button}
          </Button>
        </div>
      </div>
    </main>
  );
}
