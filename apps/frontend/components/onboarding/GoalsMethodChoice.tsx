"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { getSessionStatus } from "@/actions/auth"
import { upsertGoals } from "@/actions/goals"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { useLocale } from "@/components/providers/LocaleProvider"
import {
  SUGGESTED_GOALS,
  SUGGESTED_GOALS_CALORIES,
  SUGGESTED_MACRO_PERCENTAGES,
} from "@/lib/nutrition/macros"
import { savePendingGoals } from "@/lib/onboarding"
import { translateServerError } from "@/lib/i18n/serverErrors"

export default function GoalsMethodChoice() {
  const router = useRouter()
  const { t, locale } = useLocale()
  const [savingDefaults, setSavingDefaults] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Same split as the two goals forms: save for a signed-in user, or carry the
  // goals to registration when onboarding was opened from the landing page.
  async function useSuggestedGoals() {
    setError(null)
    setSavingDefaults(true)
    try {
      const status = await getSessionStatus()
      if (status === "unreachable") {
        setError(t("somethingWentWrong"))
        setSavingDefaults(false)
        return
      }
      if (status === "unauthenticated") {
        savePendingGoals(SUGGESTED_GOALS)
        router.push("/register")
        return
      }

      // "refreshable" still has a usable refresh token; upsertGoals retries
      // through the API helper, so only a real failure should show an error.
      const result = await upsertGoals(SUGGESTED_GOALS)
      if (!result.success) {
        setError(translateServerError(locale, result.message))
        setSavingDefaults(false)
        return
      }
      router.push("/dashboard")
    } catch {
      setError(t("somethingWentWrong"))
      setSavingDefaults(false)
    }
  }

  return (
    <div className="flex w-full max-w-sm flex-col gap-5">
      <h1 className="sr-only">{t("goalsMethodTitle")}</h1>

      <Card className="w-full">
        <CardHeader>
          <CardTitle>{t("goalsMethodTitle")}</CardTitle>
          <CardDescription>{t("experienceDescription")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-3">
            <Button
              type="button"
              className="w-full"
              disabled={savingDefaults}
              onClick={() => router.push("/onboarding/calculator")}
            >
              {t("calculateMyGoals")}
            </Button>
            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={savingDefaults}
              onClick={() => router.push("/onboarding/goals")}
            >
              {t("knowMyGoals")}
            </Button>

            <div className="flex flex-col gap-1 rounded-lg border border-border p-3">
              <Button
                type="button"
                variant="secondary"
                className="w-full"
                disabled={savingDefaults}
                onClick={useSuggestedGoals}
              >
                {savingDefaults ? t("saving") : t("useDefaultGoals")}
              </Button>
              <p className="text-xs text-muted-foreground">
                {t("defaultGoalsDescription", {
                  calories: SUGGESTED_GOALS_CALORIES,
                  carbs: SUGGESTED_MACRO_PERCENTAGES.carbs,
                  protein: SUGGESTED_MACRO_PERCENTAGES.protein,
                  fat: SUGGESTED_MACRO_PERCENTAGES.fat,
                })}
              </p>
            </div>

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
