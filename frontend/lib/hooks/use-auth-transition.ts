"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import type { ButtonState } from "@/components/ui/motion/button"

type AuthTransitionOptions = {
  pending: boolean
  destination: string | null
  onSuccess?: () => void
}

export function useAuthTransition({ pending, destination, onSuccess }: AuthTransitionOptions) {
  const router = useRouter()

  useEffect(() => {
    if (!destination) return

    onSuccess?.()
    const timer = setTimeout(() => {
      router.push(destination)
      // Refresh the cached root layout so the logo targets the signed-in home.
      router.refresh()
    }, 600)
    return () => clearTimeout(timer)
  }, [destination, onSuccess, router])

  const buttonState: ButtonState = destination ? "success" : pending ? "loading" : "idle"
  return { buttonState, isBusy: pending || Boolean(destination) }
}
