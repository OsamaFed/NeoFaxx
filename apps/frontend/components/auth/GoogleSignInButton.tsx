"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { signInWithGoogle } from "@/actions/auth"
import { StatefulButton } from "@/components/ui/motion/button"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useLocale } from "@/components/providers/LocaleProvider"
import { translateServerError } from "@/lib/i18n/serverErrors"
import { clearPendingGoals } from "@/lib/onboarding"
import { useAuthTransition } from "@/lib/hooks/use-auth-transition"

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID
const GOOGLE_SCRIPT_URL = "https://accounts.google.com/gsi/client"

type GoogleCredential = {
  credential: string
  select_by?: string
  client_id?: string
}

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: {
            client_id: string
            callback: (response: GoogleCredential) => void
            auto_select?: boolean
            cancel_on_tap_outside?: boolean
            ux_mode?: "popup" | "redirect"
          }) => void
          renderButton: (
            element: HTMLElement,
            options: {
              type?: "standard" | "icon"
              theme?: "outline" | "filled_blue" | "filled_black"
              size?: "large" | "medium" | "small"
              text?: "signin_with" | "signup_with" | "continue_with" | "signin"
              shape?: "rectangular" | "pill" | "circle" | "square"
              logo_alignment?: "left" | "center"
              width?: number
            }
          ) => void
        }
      }
    }
  }
}

let googleScriptPromise: Promise<void> | null = null

function loadGoogleScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("No window"))
  if (window.google?.accounts?.id) return Promise.resolve()
  if (googleScriptPromise) return googleScriptPromise

  googleScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      `script[src="${GOOGLE_SCRIPT_URL}"]`
    )

    const onLoad = () => {
      if (window.google?.accounts?.id) {
        resolve()
      } else {
        googleScriptPromise = null
        reject(new Error("Google Identity Services unavailable"))
      }
    }

    const onError = () => {
      googleScriptPromise = null
      reject(new Error("Failed to load Google script"))
    }

    if (existing) {
      existing.addEventListener("load", onLoad, { once: true })
      existing.addEventListener("error", onError, { once: true })
      if (window.google?.accounts?.id) resolve()
      return
    }

    const script = document.createElement("script")
    script.src = GOOGLE_SCRIPT_URL
    script.async = true
    script.defer = true
    script.onload = onLoad
    script.onerror = onError
    document.head.appendChild(script)
  })

  return googleScriptPromise
}

function GoogleLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden="true" className={className}>
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  )
}

export function GoogleSignInButton({
  onError,
  onPendingChange,
}: {
  onError?: (message: string) => void
  onPendingChange?: (pending: boolean) => void
}) {
  const { t, locale } = useLocale()

  const containerRef = useRef<HTMLDivElement>(null)
  const googleButtonRef = useRef<HTMLDivElement>(null)
  const pendingRef = useRef(false)
  const [pending, setPending] = useState(false)
  const [destination, setDestination] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [scriptReady, setScriptReady] = useState(false)
  const [linkToken, setLinkToken] = useState<string | null>(null)
  const [linkPassword, setLinkPassword] = useState("")
  const { buttonState } = useAuthTransition({ pending, destination, onSuccess: clearPendingGoals })

  const handleCredentialResponse = useCallback(
    async (response: GoogleCredential, existingPassword?: string) => {
      if (!response?.credential) {
        const message = t("somethingWentWrong")
        setError(message)
        onError?.(message)
        return
      }

      if (pendingRef.current) return

      pendingRef.current = true
      setPending(true)
      onPendingChange?.(true)
      setError(null)

      let succeeded = false
      try {
        const result = await signInWithGoogle(response.credential, existingPassword)

        if (!result.success) {
          if (result.linkPasswordRequired) setLinkToken(response.credential)
          const message = result.messageKey
            ? t(result.messageKey)
            : translateServerError(locale, result.message)

          setError(message)
          onError?.(message)
          return
        }

        setDestination(result.isNewUser ? "/onboarding/experience" : "/dashboard")
        succeeded = true
      } catch (err: unknown) {
        const message = err instanceof Error
          ? translateServerError(locale, err.message)
          : t("somethingWentWrong")

        setError(message)
        onError?.(message)
      } finally {
        // Successful auth may finish before the next page is ready.
        if (!succeeded) {
          pendingRef.current = false
          setPending(false)
          onPendingChange?.(false)
        }
      }
    },
    [onError, onPendingChange, t, locale]
  )

  useEffect(() => {
    if (!CLIENT_ID) return

    let cancelled = false

    loadGoogleScript()
      .then(() => {
        if (!cancelled) setScriptReady(true)
      })
      .catch((err: unknown) => {
        console.error("Google script loading error:", err)
        if (!cancelled) {
          const message = t("somethingWentWrong")
          setError(message)
          onError?.(message)
        }
      })

    return () => {
      cancelled = true
    }
  }, [onError, t])

  useEffect(() => {
    if (!CLIENT_ID || !scriptReady || !googleButtonRef.current || !containerRef.current) return

    const googleContainer = googleButtonRef.current
    const outerContainer = containerRef.current

    const render = () => {
      if (!window.google?.accounts?.id || !googleContainer || !outerContainer) return

      try {
        googleContainer.innerHTML = ""

        window.google.accounts.id.initialize({
          client_id: CLIENT_ID,
          callback: handleCredentialResponse,
          auto_select: false,
          cancel_on_tap_outside: true,
          ux_mode: "popup",
        })

        const width = Math.max(200, Math.floor(outerContainer.getBoundingClientRect().width))
        window.google.accounts.id.renderButton(googleContainer, {
          type: "standard",
          theme: "outline",
          size: "large",
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "left",
          width,
        })
      } catch (err) {
        console.error("Google sign-in error:", err)
        const message = t("somethingWentWrong")
        setError(message)
        onError?.(message)
      }
    }

    const raf = requestAnimationFrame(() => {
      render()
      // Re-render after a short delay in case width wasn't ready
      setTimeout(render, 100)
    })

    const resizeObserver = new ResizeObserver(() => {
      render()
    })
    resizeObserver.observe(outerContainer)

    return () => {
      cancelAnimationFrame(raf)
      resizeObserver.disconnect()
      googleContainer.innerHTML = ""
    }
  }, [handleCredentialResponse, scriptReady, t, onError])

  if (!CLIENT_ID) return null

  return (
    <div className="flex flex-col gap-2">
      <div ref={containerRef} className="relative w-full">
        <StatefulButton
          type="button"
          variant="outline"
          state={buttonState}
          loadingText={t("loggingIn")}
          successText={t("loginSuccess")}
          icon={<GoogleLogo className="size-4" />}
          disabled={pending || !scriptReady}
          className="w-full pointer-events-none"
          tabIndex={-1}
          aria-hidden={!pending}
        >
          {t("continueWithGoogle")}
        </StatefulButton>

        <div
          ref={googleButtonRef}
          inert={pending}
          className={`absolute inset-0 z-10 flex items-center justify-center overflow-hidden opacity-[0.01] ${
            pending || !scriptReady ? "pointer-events-none" : ""
          }`}
          aria-label={t("continueWithGoogle")}
        />
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {linkToken && (
        <form className="flex flex-col gap-2" onSubmit={(event) => {
          event.preventDefault()
          void handleCredentialResponse({ credential: linkToken }, linkPassword)
        }}>
          <Label htmlFor="google-link-password">{t("googleLinkPasswordLabel")}</Label>
          <Input id="google-link-password" type="password" autoComplete="current-password" required value={linkPassword} onChange={(event) => setLinkPassword(event.target.value)} />
          <Button type="submit" disabled={pending}>{t("googleLinkSubmit")}</Button>
          <Button type="button" variant="outline" disabled={pending} onClick={() => { setLinkToken(null); setLinkPassword(""); setError(null) }}>{t("cancel")}</Button>
        </form>
      )}
    </div>
  )
}
