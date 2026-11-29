"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { getProfile } from "@/actions/auth"
import { upsertGoals } from "@/actions/goals"
import { Button } from "@/components/ui/button"
import { AuthLoader } from "@/components/auth/AuthLoader"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { NumericInput, type NumericValue } from "@/components/ui/NumericInput"
import { Label } from "@/components/ui/label"
import { MacroEditor } from "@/components/onboarding/MacroEditor"
import { useLocale } from "@/components/providers/LocaleProvider"
import { savePendingGoals } from "@/lib/onboarding"
import { MAX_CALORIES } from "@/lib/limits"
import {
  DEFAULT_MACRO_PERCENTAGES,
  gramsFor,
  toNumber,
  type MacroPercentages,
} from "@/lib/nutrition/macros"
import { goalsOverLimit, parseGoalFormData, validateGoals } from "@/lib/validation/goalsValidation"
import { translateServerError } from "@/lib/i18n/serverErrors"

export default function ManualGoalsForm() {
  const router = useRouter()
  const { t, locale } = useLocale()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [calories, setCalories] = useState<NumericValue>("")
  const [percentages, setPercentages] = useState<MacroPercentages>(() => ({
    ...DEFAULT_MACRO_PERCENTAGES,
  }))

  const caloriesNum = toNumber(calories)
  const grams = gramsFor(caloriesNum, percentages)
  const overLimit = goalsOverLimit({
    calories,
    protein: grams.protein,
    carbs: grams.carbs,
    fat: grams.fat,
  })

  async function continueToAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    setError(null)
    if (overLimit) return
    const goals = parseGoalFormData(new FormData(event.currentTarget))

    const validationError = validateGoals(goals, t)
    if (validationError) {
      setError(validationError)
      return
    }

    setPending(true)
    try {
      const profile = await getProfile()
      if (profile) {
        const result = await upsertGoals(goals)
        if (result.success) {
          router.push("/dashboard")
        } else {
          setError(translateServerError(locale, result.message))
          setPending(false)
        }
        return
      }

      savePendingGoals(goals)
      router.push("/register")
    } catch {
      setError(t("somethingWentWrong"))
      setPending(false)
    }
  }

  return (
    <div className="flex w-full max-w-sm flex-col gap-5">
      <h1 className="sr-only">{t("manualTargetsTitle")}</h1>

      <Card className="w-full">
        <CardHeader>
          <CardTitle>{t("manualTargetsTitle")}</CardTitle>
          <CardDescription>{t("manualTargetsDescription")}</CardDescription>

          <div className="flex items-center gap-3 pt-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">1 · {t("yourTargets")}</span>
            <div className="h-px flex-1 bg-border" />
          </div>
        </CardHeader>
        <CardContent>
          <form onSubmit={continueToAccount} aria-busy={pending} inert={pending} className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-2">
                <Label htmlFor="calories">{t("targetCalories")}</Label>
                <span className="text-xs text-muted-foreground">{t("kcalUnit")}</span>
              </div>
              <NumericInput
                id="calories"
                name="calories"
                value={calories}
                onChange={(value) => {
                  setCalories(value)
                  setError(null)
                }}
                required
                max={MAX_CALORIES}
              />
            </div>

            <MacroEditor
              calories={caloriesNum}
              percentages={percentages}
              onApply={(next) => {
                setPercentages(next)
                setError(null)
              }}
            />

            <input type="hidden" name="protein" value={grams.protein} readOnly />
            <input type="hidden" name="carbs" value={grams.carbs} readOnly />
            <input type="hidden" name="fat" value={grams.fat} readOnly />

            <Button type="submit" disabled={pending} className="w-full">
              {pending ? t("saving") : t("continue")}
            </Button>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </form>
        </CardContent>
        <div className="flex px-4 pt-3">
          <Link
            href="/onboarding/experience"
            inert={pending}
            className="w-fit text-sm text-muted-foreground hover:text-foreground"
          >
            {t("goBack")}
          </Link>
        </div>
      </Card>
      {pending && <AuthLoader label={t("saving")} />}
    </div>
  )
}
