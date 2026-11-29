// Mirrors apps/frontend/lib/nutrition/mealServing.ts. This only verifies a client-computed resize;
// it never replaces the submitted nutrition with server-computed values.
export function isServingResize(existing, next) {
  const baseSize = Number(existing.serving_size ?? 1)
  const baseUnit = existing.serving_unit ?? "serving"
  const size = Number(next.serving_size)
  if (!Number.isFinite(baseSize) || baseSize <= 0 || !Number.isFinite(size) || size <= 0 || next.serving_unit !== baseUnit) {
    return false
  }
  const ratio = size / baseSize
  return ["calories", "protein", "carbs", "fat"].every((key) => {
    const original = Number(existing[key])
    const precision = key === "calories" ? 1 : 10
    const expected = size === baseSize ? original : Math.round(original * ratio * precision) / precision
    return Number.isFinite(expected) && Number(next[key]) === expected
  })
}
