"use client";

import * as React from "react";
import { Toast as ToastPrimitive } from "@base-ui/react/toast";
import { CheckCircle2, Info, Loader2, X, XCircle } from "lucide-react";

import { cn } from "@/lib/utils";
import { useLocale } from "@/components/providers/LocaleProvider";

const toastManager = ToastPrimitive.createToastManager();

type ToastHelpers = {
  id?: string;
  description?: React.ReactNode;
  timeout?: number;
};

export const toast = {
  add: toastManager.add.bind(toastManager),
  close: toastManager.close.bind(toastManager),
  update: toastManager.update.bind(toastManager),
  promise: toastManager.promise.bind(toastManager),
  success: (title: React.ReactNode, options?: ToastHelpers) =>
    toastManager.add({
      type: "success",
      title,
      timeout: 3500,
      ...options,
    }),
  error: (title: React.ReactNode, options?: ToastHelpers) =>
    toastManager.add({
      type: "error",
      title,
      priority: "high",
      timeout: 6000,
      ...options,
    }),
};

function ToastIcon({ type }: { type?: string }) {
  if (type === "success") {
    return <CheckCircle2 className="size-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden />;
  }
  if (type === "error") {
    return <XCircle className="size-5 shrink-0 text-destructive" aria-hidden />;
  }
  if (type === "loading") {
    return <Loader2 className="size-5 shrink-0 animate-spin text-muted-foreground" aria-hidden />;
  }
  return <Info className="size-5 shrink-0 text-muted-foreground" aria-hidden />;
}

function ToastList() {
  const { toasts } = ToastPrimitive.useToastManager();
  const { t } = useLocale();

  return (
    <>
      {toasts.map((item) => (
        <ToastPrimitive.Root
          key={item.id}
          toast={item}
          data-slot="toast"
          swipeDirection={["up", "down", "left", "right"]}
          className={cn(
            "pointer-events-auto w-full rounded-2xl border border-border bg-card p-4 shadow-lg outline-none will-change-transform",
            "transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
            "data-starting-style:-translate-y-4 data-starting-style:scale-[0.96] data-starting-style:opacity-0",
            "data-ending-style:translate-y-1 data-ending-style:scale-[0.98] data-ending-style:opacity-0",
            "data-limited:hidden motion-reduce:transition-none"
          )}
        >
          <ToastPrimitive.Content
            data-slot="toast-content"
            className="flex w-full items-start gap-2.5"
          >
            <ToastIcon type={item.type} />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              {item.title != null && (
                <ToastPrimitive.Title
                  data-slot="toast-title"
                  className="text-sm font-medium text-foreground"
                >
                  {item.title}
                </ToastPrimitive.Title>
              )}
              {item.description != null && (
                <ToastPrimitive.Description
                  data-slot="toast-description"
                  className="text-sm text-muted-foreground"
                >
                  {item.description}
                </ToastPrimitive.Description>
              )}
              {item.actionProps != null && (
                <ToastPrimitive.Action
                  data-slot="toast-action"
                  className="mt-1.5 self-start rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                />
              )}
            </div>
            <ToastPrimitive.Close
              data-slot="toast-close"
              aria-label={t("close")}
              className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <X className="size-4" aria-hidden />
            </ToastPrimitive.Close>
          </ToastPrimitive.Content>
        </ToastPrimitive.Root>
      ))}
    </>
  );
}

export function Toaster() {
  return (
    <ToastPrimitive.Provider toastManager={toastManager} limit={3} timeout={4000}>
      <ToastPrimitive.Portal>
        <ToastPrimitive.Viewport
          data-slot="toast-viewport"
          className="fixed top-[calc(env(safe-area-inset-top)+0.75rem)] left-1/2 z-[100] flex w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 flex-col gap-2 outline-none"
        >
          <ToastList />
        </ToastPrimitive.Viewport>
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  );
}
