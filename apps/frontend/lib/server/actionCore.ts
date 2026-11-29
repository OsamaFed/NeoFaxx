import { toErrorMessage } from "../utils.ts";

// Invalidate every affected view after a successful write.
export const MEAL_VIEW_PATHS = ["/dashboard", "/meals", "/meals/history"] as const;
export const GOAL_VIEW_PATHS = ["/dashboard", "/meals", "/account"] as const;
export const RECIPE_VIEW_PATHS = ["/dashboard", "/meals", "/meals/history", "/recipes"] as const;

// Match ApiError structurally to avoid importing its server-only module.
export function actionFailure(
  error: unknown,
  fallback: string
): { message: string; code?: string; details?: unknown } {
  const message = toErrorMessage(error, fallback);
  const candidate = error as { code?: unknown; details?: unknown } | null | undefined;
  if (candidate && typeof candidate === "object" && typeof candidate.code === "string" && candidate.code) {
    return { message, code: candidate.code, details: candidate.details };
  }
  return { message };
}
