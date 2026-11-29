"use client"

import { useEffect } from "react"
import { Loader2 } from "lucide-react"

// Hidden from AT: the button already announces progress with aria-live/aria-busy.
export function AuthLoader({ label }: { label?: string }) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  return (
    <div
      data-slot="auth-loader"
      aria-hidden="true"
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center gap-3 bg-background/95 backdrop-blur-md"
    >
      <Loader2 className="size-8 animate-spin text-primary motion-reduce:animate-none" />
      {label ? <p className="text-sm font-medium text-muted-foreground">{label}</p> : null}
    </div>
  )
}
