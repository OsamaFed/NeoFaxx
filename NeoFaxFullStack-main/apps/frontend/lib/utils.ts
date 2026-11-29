import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getLocalDateString(date: Date = new Date()): string {
  return date.toLocaleDateString("en-CA");
}

export function shiftDateString(dateString: string, days: number): string {
  const [year, month, day] = dateString.split("-").map(Number);
  const shifted = new Date(year, month - 1, day + days);
  const shiftedYear = shifted.getFullYear();
  const shiftedMonth = String(shifted.getMonth() + 1).padStart(2, "0");
  const shiftedDay = String(shifted.getDate()).padStart(2, "0");
  return `${shiftedYear}-${shiftedMonth}-${shiftedDay}`;
}

// The meals date also arrives from a client-writable cookie, so a shape check
// alone is not enough — 2026-02-30 parses, it just rolls over to March 2.
// Built from local calendar fields rather than parsed so the check cannot be
// thrown off by a DST shift at midnight.
export function isDateString(value: string | undefined | null): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
}

export function formatMealTime(isoString: string, locale: "en" | "ar" = "en"): string {
  return new Date(isoString).toLocaleTimeString(locale === "ar" ? "ar-u-nu-arab" : "en-US", {
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatDetailedDate(date: Date | string, locale: "en" | "ar" = "en"): string {
  let d: Date;
  if (typeof date === "string") {
    d = /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00`) : new Date(date);
  } else {
    d = date;
  }
  return d.toLocaleDateString(locale === "ar" ? "ar-u-nu-arab" : "en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function toErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}
