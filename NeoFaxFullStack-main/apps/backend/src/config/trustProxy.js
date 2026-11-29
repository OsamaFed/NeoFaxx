// Express accepts false, a hop count, or a trust function. Keep configuration
// intentionally narrow so deployment mistakes fail before the listener opens.
export function parseTrustProxy(value = process.env.TRUST_PROXY) {
  if (value === undefined || value === "") return 1
  if (value === "false") return false
  if (/^(0|[1-9]\d*)$/.test(value)) {
    const parsed = Number(value)
    if (Number.isSafeInteger(parsed)) return parsed
  }
  throw new Error("TRUST_PROXY must be 'false' or a non-negative integer hop count")
}
