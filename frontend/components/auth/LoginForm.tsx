"use client"

import { useActionState, useState } from "react"
import Link from "next/link"
import { login } from "@/actions/auth"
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
import { useAuthTransition } from "@/lib/hooks/use-auth-transition"
import { translateServerError } from "@/lib/i18n/serverErrors"

export default function LoginForm() {
  const [state, formAction, pending] = useActionState(login, undefined)
  const [googlePending, setGooglePending] = useState(false)
  const { buttonState, isBusy } = useAuthTransition({
    pending,
    destination: state?.success ? "/dashboard" : null,
  })
  const isLoading = isBusy || googlePending
  const { t, locale } = useLocale()
  const error = state?.messageKey
    ? t(state.messageKey)
    : state?.message
      ? translateServerError(locale, state.message)
      : undefined

  return (
    <div className="flex flex-col gap-8">
      <h1 className="sr-only">{t("login")}</h1>

      <Card className="relative">
        <CardHeader>
          <CardTitle>{t("loginTitle")}</CardTitle>
          <CardDescription>{t("loginSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={formAction}>
            <FieldGroup>
              <div inert={isBusy}>
                <GoogleSignInButton onPendingChange={setGooglePending} />
              </div>

              <FieldSeparator>{t("or")}</FieldSeparator>

              <Field>
                <FieldLabel htmlFor="email">{t("email")}</FieldLabel>
                <Input id="email" type="email" name="email" placeholder={t("emailPlaceholder")} disabled={isLoading} required />
              </Field>
              <Field>
                <FieldLabel htmlFor="password">{t("password")}</FieldLabel>
                <Input id="password" type="password" name="password" disabled={isLoading} required />
                <div className="flex justify-end">
                  <Link
                    href="/forgot-password"
                    inert={isLoading}
                    className="text-sm underline underline-offset-4 hover:text-primary"
                  >
                    {t("forgotPassword")}
                  </Link>
                </div>
              </Field>
              <StatefulButton
                state={buttonState}
                disabled={isLoading}
                type="submit"
                loadingText={t("loggingIn")}
                successText={t("loginSuccess")}
                className="w-full"
              >
                {t("login")}
              </StatefulButton>
              {error && <FieldError>{error}</FieldError>}
            </FieldGroup>
          </form>
        </CardContent>
      </Card>

      {isLoading && <AuthLoader label={t("loggingIn")} />}

      <p className="text-center text-sm text-muted-foreground">
        {t("dontHaveAccount")}{" "}
        <Link
          href="/register"
          inert={isLoading}
          className="text-foreground underline underline-offset-4 hover:text-primary"
        >
          {t("register")}
        </Link>
      </p>
    </div>
  )
}
