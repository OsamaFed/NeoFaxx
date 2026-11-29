"use client"

import { useEffect, useRef, useState, useActionState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { calculateCalories, getProfile } from "@/actions/auth"
import { upsertGoals } from "@/actions/goals"
import { MacroSplitPicker, selectClassName } from "@/components/goals/MacroSplitPicker"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { NumericInput, type NumericValue } from "@/components/ui/NumericInput"
import { Label } from "@/components/ui/label"
import { useLocale } from "@/components/providers/LocaleProvider"
import { localizeDigits, type TranslationKey } from "@/lib/i18n/dictionary"
import { translateServerError } from "@/lib/i18n/serverErrors"
import { savePendingGoals } from "@/lib/onboarding"
import { MAX_CALORIES } from "@/lib/limits"
import { gramsFor, type MacroPercentages } from "@/lib/nutrition/macros"
import { goalsOverLimit, parseGoalFormData, validateGoals } from "@/lib/validation/goalsValidation"
import { MacroEditor } from "@/components/onboarding/MacroEditor"
import { MACRO_SPLITS, splitToPercentages, type MacroSplitId } from "@/lib/nutrition/macroSplits"

type State = {
  result?: { bmr: number; tdee: number }
  message?: string
  messageKey?: TranslationKey
}

export default function CalculatorForm() {
  const router = useRouter()
  const [calculation, calculateAction, calculating] = useActionState<State, FormData>(calculateCalories, {})
  const { t, locale } = useLocale()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [splitId, setSplitId] = useState<MacroSplitId>("balanced")
  const [caloriesValue, setCaloriesValue] = useState<NumericValue>("")
  const [percentages, setPercentages] = useState<MacroPercentages>(() =>
    splitToPercentages(MACRO_SPLITS[0])
  )
  // Controlled fields survive React's reset after the server action returns.
  const [weightKg, setWeightKg] = useState("")
  const [heightCm, setHeightCm] = useState("")
  const [age, setAge] = useState("")
  const [gender, setGender] = useState("male")
  const [activityLevel, setActivityLevel] = useState("moderate")
  const calculated = calculation.result
  const calculationError = calculation.messageKey
    ? t(calculation.messageKey)
    : calculation.message
      ? translateServerError(locale, calculation.message)
      : undefined

  const lastAppliedTdee = useRef<number | null>(null)
  const splitIdRef = useRef<MacroSplitId>(splitId)

  useEffect(() => {
    splitIdRef.current = splitId
  }, [splitId])

  useEffect(() => {
    if (!calculated || calculated.tdee === lastAppliedTdee.current) return
    lastAppliedTdee.current = calculated.tdee
    setCaloriesValue(calculated.tdee)
    const option = MACRO_SPLITS.find((entry) => entry.id === splitIdRef.current)
    if (option) {
      setPercentages(splitToPercentages(option))
    }
  }, [calculated])

  function applySplit(id: MacroSplitId) {
    setSplitId(id)
    const option = MACRO_SPLITS.find((entry) => entry.id === id)
    const kcal = Number(caloriesValue)
    if (!option || !Number.isFinite(kcal) || kcal <= 0) return
    setPercentages(splitToPercentages(option))
  }

  const calories = Number(caloriesValue)
  const grams = gramsFor(calories, percentages)
  const overLimit = goalsOverLimit({
    calories: caloriesValue,
    protein: grams.protein,
    carbs: grams.carbs,
    fat: grams.fat,
  })

  async function continueToAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    if (overLimit) return
    const goals = parseGoalFormData(new FormData(event.currentTarget))

    const validationError = validateGoals(goals, t)
    if (validationError) {
      setError(validationError)
      return
    }

    const profile = await getProfile()
    if (profile) {
      setPending(true)
      const result = await upsertGoals(goals)
      setPending(false)
      if (result.success) {
        router.push("/dashboard")
      } else {
        setError(translateServerError(locale, result.message))
      }
      return
    }

    savePendingGoals(goals)
    router.push("/register")
  }

  return (
    <div className="flex w-full max-w-sm flex-col gap-5">
      <h1 className="sr-only">{t("calculatorTargetsTitle")}</h1>

      <Card className="w-full">
        <CardHeader>
          <CardTitle>{t("calculatorTargetsTitle")}</CardTitle>
          <CardDescription>{t("experienceDescription")}</CardDescription>

          <div className="flex items-center gap-3 pt-3 text-xs text-muted-foreground">
            <span className={calculated ? "text-muted-foreground" : "font-medium text-foreground"}>
              1 · {t("yourDetails")}
            </span>
            <div className="h-px flex-1 bg-border" />
            <span className={calculated ? "font-medium text-foreground" : "text-muted-foreground"}>
              2 · {t("yourTargets")}
            </span>
          </div>
        </CardHeader>

        <CardContent>
          <div className="flex flex-col gap-6">
            <form action={calculateAction} className="flex flex-col gap-5">
              <div className="grid grid-cols-2 gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="weightKg">{t("weight")}</Label>
                  <Input
                    id="weightKg"
                    name="weightKg"
                    type="number"
                    min="1"
                    step="0.1"
                    required
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="heightCm">{t("height")}</Label>
                  <Input
                    id="heightCm"
                    name="heightCm"
                    type="number"
                    min="1"
                    step="0.1"
                    required
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="age">{t("age")}</Label>
                  <Input
                    id="age"
                    name="age"
                    type="number"
                    min="1"
                    required
                    value={age}
                    onChange={(e) => setAge(e.target.value)}
                  />
                </div>
                <div className="flex flex-col gap-2">
                  <Label htmlFor="gender">{t("gender")}</Label>
                  <select
                    id="gender"
                    name="gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className={selectClassName}
                  >
                    <option value="male">{t("male")}</option>
                    <option value="female">{t("female")}</option>
                  </select>
                </div>
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="activityLevel">{t("activityLevel")}</Label>
                <select
                  id="activityLevel"
                  name="activityLevel"
                  value={activityLevel}
                  onChange={(e) => setActivityLevel(e.target.value)}
                  className={selectClassName}
                >
                  <option value="sedentary">{t("sedentary")}</option>
                  <option value="light">{t("light")}</option>
                  <option value="moderate">{t("moderate")}</option>
                  <option value="active">{t("active")}</option>
                </select>
              </div>
              <Button disabled={calculating} type="submit" className="w-full">
                {calculating ? t("calculating") : t("calculate")}
              </Button>
              {calculationError && <p className="text-sm text-destructive">{calculationError}</p>}
            </form>

          {calculated && (
            <div className="flex flex-col gap-4 border-t border-border pt-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-md border border-border bg-background p-3">
                  <p className="text-xs text-muted-foreground">{t("bmrShort")}</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {localizeDigits(calculated.bmr, locale)} <span className="text-xs font-normal text-muted-foreground">{t("kcalUnit")}</span>
                  </p>
                </div>
                <div className="rounded-md border border-border bg-background p-3">
                  <p className="text-xs text-muted-foreground">{t("tdeeShort")}</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">
                    {localizeDigits(calculated.tdee, locale)} <span className="text-xs font-normal text-muted-foreground">{t("kcalUnit")}</span>
                  </p>
                </div>
              </div>

              <form onSubmit={continueToAccount} className="flex flex-col gap-5">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="calculatedCalories">{t("recommendedIntake")}</Label>
                  <NumericInput
                    id="calculatedCalories"
                    name="calories"
                    value={caloriesValue}
                    onChange={setCaloriesValue}
                    required
                    max={MAX_CALORIES}
                  />
                </div>

                <MacroSplitPicker value={splitId} onChange={applySplit} calories={calories} />

                <MacroEditor
                  calories={calories}
                  percentages={percentages}
                  onApply={setPercentages}
                />

                <input type="hidden" name="protein" value={grams.protein} readOnly />
                <input type="hidden" name="carbs" value={grams.carbs} readOnly />
                <input type="hidden" name="fat" value={grams.fat} readOnly />

                <Button type="submit" disabled={pending} className="w-full">
                  {pending ? t("saving") : t("continue")}
                </Button>
                {error && <p className="text-sm text-destructive">{error}</p>}
              </form>
            </div>
          )}
        </div>
      </CardContent>

      <div className="flex px-4 pt-3">
        <Link
          href="/onboarding/experience"
          className="w-fit text-sm text-muted-foreground hover:text-foreground"
        >
          {t("goBack")}
        </Link>
      </div>
      </Card>
    </div>
  )
}
