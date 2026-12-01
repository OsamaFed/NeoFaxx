"use client";

import { useCallback, useRef, useState } from "react";
import {
  classifyMealConsistency,
  normalizeMealValues,
  type MealConsistency,
  type MealMacros,
} from "@/lib/nutrition/mealConsistency";

/*
 * Confirmation applies only to the submitted FormData snapshot, never the next meal.
 * This gate controls dialogs; the backend independently enforces consistency.
 */
export function useMealConsistencyGate() {
  const [pending, setPending] = useState<{ formData: FormData; values: MealMacros; consistency: MealConsistency } | null>(null);
  // A synchronous ref blocks double taps before pending state renders.
  const submitting = useRef(false);

  const reset = useCallback(() => {
    submitting.current = false;
    setPending(null);
  }, []);

  /** True means submit now; false means a warning/blocked dialog opened. */
  const check = useCallback((formData: FormData, values: MealMacros): boolean => {
    const consistency = classifyMealConsistency(values);
    if (consistency.status === "normal") return true;
    setPending({ formData, values: normalizeMealValues(values), consistency });
    return false;
  }, []);

  const confirmedFormData = useCallback((): FormData | null => {
    if (!pending) return null;
    const copy = new FormData();
    for (const [key, value] of pending.formData.entries()) copy.append(key, value);
    copy.set("confirmMismatch", "true");
    return copy;
  }, [pending]);

  /** Claim the one-shot lock and snapshot; null prevents duplicate submission. */
  const claimConfirmation = useCallback((): FormData | null => {
    if (submitting.current) return null;
    submitting.current = true;
    const copy = confirmedFormData();
    setPending(null);
    return copy;
  }, [confirmedFormData]);

  return {
    pending,
    check,
    claimConfirmation,
    reset,
  };
}
