"use client"

import { useActionState, useEffect, useState } from "react"
import Link from "next/link"
import { register } from "@/actions/auth"
import { AuthLoader } from "@/components/auth/AuthLoader"
import { GoogleSignInButton } from "@/components/auth/GoogleSignInButton"
import { StatefulButton } from "@/components/ui/motion/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useLocale } from "@/components/providers/LocaleProvider"
import { clearPendingGoals, getPendingGoals, type PendingGoals } from "@/lib/onboarding"
import { useAuthTransition } from "@/lib/hooks/use-auth-transition"
import { translateServerError } from "@/lib/i18n/serverErrors"

export default function RegisterForm() {
  const [state, formAction, pending] = useActionState(register, undefined)
  const { t, locale } = useLocale()
  const error = state?.messageKey
    ? t(state.messageKey)
    : state?.message
      ? translateServerError(locale, state.message)
      : undefined
  const [pendingGoals, setPendingGoals] = useState<PendingGoals | null>(null)
  const [googlePending, setGooglePending] = useState(false)
  const { buttonState, isBusy } = useAuthTransition({
    pending,
    destination: state?.success ? (pendingGoals ? "/dashboard" : "/onboarding/experience") : null,
    onSuccess: clearPendingGoals,
  })
  const isLoading = isBusy || googlePending

  useEffect(() => {
    const timer = setTimeout(() => setPendingGoals(getPendingGoals()), 0)
    return () => clearTimeout(timer)
  }, [])

  return (
    <div className="flex flex-col gap-8">
      <h1 className="sr-only">{t("register")}</h1>

      <Card className="relative">
        <CardHeader>
          <CardTitle>{t("registerTitle")}</CardTitle>
          <CardDescription>{t("registerSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction}>
            {pendingGoals && (
              <input type="hidden" name="calories" value={pendingGoals.calories} />
            )}
            {pendingGoals && (
              <input type="hidden" name="protein" value={pendingGoals.protein} />
            )}
            {pendingGoals && (
              <input type="hidden" name="carbs" value={pendingGoals.carbs} />
            )}
            {pendingGoals && (
              <input type="hidden" name="fat" value={pendingGoals.fat} />
            )}
            <FieldGroup>
              <div inert={isBusy}>
                <GoogleSignInButton onPendingChange={setGooglePending} />
              </div>

              <FieldSeparator>{t("or")}</FieldSeparator>

              <Field>
                <FieldLabel htmlFor="name">{t("name")}</FieldLabel>
                <Input id="name" type="text" name="name" placeholder={t("namePlaceholder")} disabled={isLoading} required />
              </Field>
              <Field>
                <FieldLabel htmlFor="email">{t("email")}</FieldLabel>
                <Input id="email" type="email" name="email" placeholder={t("emailPlaceholder")} disabled={isLoading} required />
              </Field>
              <Field>
                <FieldLabel htmlFor="password">{t("password")}</FieldLabel>
                <Input id="password" type="password" name="password" disabled={isLoading} required minLength={8} />
              </Field>
              <StatefulButton
                state={buttonState}
                disabled={isLoading}
                type="submit"
                loadingText={t("creatingAccount")}
                successText={t("registrationSuccess")}
                className="w-full"
              >
                {t("createAccount")}
              </StatefulButton>
              {error && <FieldError>{error}</FieldError>}
            </FieldGroup>
          </form>
        </CardContent>
      </Card>

      {isLoading && <AuthLoader label={t("creatingAccount")} />}

      <p className="text-center text-sm text-muted-foreground">
        {t("alreadyHaveAccount")}{" "}
        <Link
          href="/login"
          inert={isLoading}
          className="text-foreground underline underline-offset-4 hover:text-primary"
        >
          {t("login")}
        </Link>
      </p>
    </div>
  )
}
