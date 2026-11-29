
const MS_PER_DAY = 24 * 60 * 60 * 1000

// A client in UTC+X can legitimately be a day ahead of a UTC server for a few
// hours. Accept one day of slack, but reject anything further in the future:
// a date two days out is never a valid meal log regardless of timezone.
export function isAcceptableMealDate(value, today = todayString()) {
  if (!isCalendarDate(value)) return false
  return value <= addDays(today, 1)
}

export function isCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split("-").map(Number)
  if (year < 1) return false
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return Number.isFinite(parsed.getTime()) && parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() + 1 === month && parsed.getUTCDate() === day
}

function parseDateString(dateString) {
  if (!isCalendarDate(dateString)) throw new TypeError("Invalid calendar date")
  return Date.parse(`${dateString}T00:00:00.000Z`)
}

function formatTimestamp(timestamp) {
  return new Date(timestamp).toISOString().slice(0, 10)
}

export function addDays(dateString, days) {
  return formatTimestamp(parseDateString(dateString) + days * MS_PER_DAY)
}

// Inclusive day count between two calendar strings. Used to bound range
// requests before they reach the database; both ends are UTC-midnight values,
// so DST in the server's local zone cannot skew the result.
export function daysInRange(startDate, endDate) {
  return Math.floor((parseDateString(endDate) - parseDateString(startDate)) / MS_PER_DAY) + 1
}

export function todayString() {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, "0")
  const day = String(now.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}
