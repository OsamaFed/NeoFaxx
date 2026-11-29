"use client"

import { useActionState, useState } from "react"
import Link from "next/link"
import { confirmPasswordReset, requestPasswordReset } from "@/actions/auth"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { useLocale } from "@/components/providers/LocaleProvider"
import { translateServerError } from "@/lib/i18n/serverErrors"

export default function ForgotPasswordForm() {
  const { t, locale } = useLocale()
  const [email, setEmail] = useState("")
  const [requestState, requestAction, requestPending] = useActionState(requestPasswordReset, undefined)
  const [confirmState, confirmAction, confirmPending] = useActionState(confirmPasswordReset, undefined)

  const requestError = requestState?.messageKey
    ? t(requestState.messageKey)
    : requestState?.message
      ? translateServerError(locale, requestState.message)
      : undefined
  const confirmError = confirmState?.messageKey
    ? t(confirmState.messageKey)
    : confirmState?.message
      ? translateServerError(locale, confirmState.message)
      : undefined

  const backToLogin = (
    <p className="text-center text-sm text-muted-foreground">
      <Link href="/login" className="text-foreground underline underline-offset-4 hover:text-primary">
        {t("backToLogin")}
      </Link>
    </p>
  )

  if (confirmState?.success) {
    return (
      <div className="flex flex-col gap-8">
        <h1 className="sr-only">{t("forgotPasswordTitle")}</h1>
        <Card>
          <CardHeader>
            <CardTitle>{t("forgotPasswordTitle")}</CardTitle>
            <CardDescription>{t("passwordResetSuccess")}</CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/login" className={buttonVariants({ className: "w-full" })}>
              {t("backToLogin")}
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (requestState?.step === "confirm") {
    return (
      <div className="flex flex-col gap-8">
        <h1 className="sr-only">{t("forgotPasswordTitle")}</h1>
        <Card>
          <CardHeader>
            <CardTitle>{t("forgotPasswordTitle")}</CardTitle>
            <CardDescription>{t("codeSent")}</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={confirmAction}>
              <FieldGroup>
                {/* The visible address is disabled (so it is not submitted); carry it in a hidden field. */}
                <input type="hidden" name="email" value={email} />
                <Field>
                  <FieldLabel htmlFor="reset-email-confirm">{t("email")}</FieldLabel>
                  <Input id="reset-email-confirm" value={email} readOnly disabled />
                </Field>
                <Field>
                  <FieldLabel htmlFor="reset-code">{t("resetCode")}</FieldLabel>
                  <Input
                    id="reset-code"
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    pattern={"\\d{6}"}
                    dir="ltr"
                    disabled={confirmPending}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="reset-new-password">{t("newPassword")}</FieldLabel>
                  <Input
                    id="reset-new-password"
                    name="newPassword"
                    type="password"
                    minLength={8}
                    autoComplete="new-password"
                    disabled={confirmPending}
                    required
                  />
                </Field>
                {confirmError && <FieldError>{confirmError}</FieldError>}
                <Button type="submit" disabled={confirmPending} className="w-full">
                  {confirmPending ? t("resettingPassword") : t("resetPassword")}
                </Button>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>
        {backToLogin}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      <h1 className="sr-only">{t("forgotPasswordTitle")}</h1>
      <Card>
        <CardHeader>
          <CardTitle>{t("forgotPasswordTitle")}</CardTitle>
          <CardDescription>{t("forgotPasswordSubtitle")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form action={requestAction}>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="reset-email">{t("email")}</FieldLabel>
                <Input
                  id="reset-email"
                  name="email"
                  type="email"
                  placeholder={t("emailPlaceholder")}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  disabled={requestPending}
                  required
                />
              </Field>
              {requestError && <FieldError>{requestError}</FieldError>}
              <Button type="submit" disabled={requestPending} className="w-full">
                {requestPending ? t("sendingCode") : t("sendCode")}
              </Button>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
      {backToLogin}
    </div>
  )
}
