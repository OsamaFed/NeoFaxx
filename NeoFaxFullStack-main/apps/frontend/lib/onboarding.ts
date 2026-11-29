export type PendingGoals = {
  calories: number
  protein: number
  carbs: number
  fat: number
}

const STORAGE_KEY = "neofax.pendingGoals"

export function getPendingGoals(): PendingGoals | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (
      parsed &&
      typeof parsed === "object" &&
      typeof parsed.calories === "number" &&
      Number.isFinite(parsed.calories)
    ) {
      return parsed as PendingGoals
    }
    return null
  } catch {
    return null
  }
}

export function savePendingGoals(goals: PendingGoals) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(goals))
  } catch {
    // ignore storage failures (private mode, full storage, etc.)
  }
}

export function clearPendingGoals() {
  try {
    sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // ignore storage failures (private mode, full storage, etc.)
  }
}