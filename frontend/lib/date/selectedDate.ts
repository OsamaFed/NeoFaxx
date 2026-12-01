import { isDateString } from "@/lib/utils";

// Non-sensitive, client-writable day preference shared by Meals and Dashboard.
// Server Components validate it through getSelectedDate(today) in lib/server/session.ts.
export const SELECTED_DATE_COOKIE = "selectedDate";

const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

// Store "<date>|<day chosen>" so a prior day's selection expires despite the cookie lifetime.
function encodeSelectedDate(date: string, chosenOn: string): string {
  return `${date}|${chosenOn}`;
}

export function decodeSelectedDate(value: string | undefined, today: string): string | undefined {
  if (!value) return undefined;
  const [date, chosenOn] = value.split("|");
  if (!isDateString(date) || !isDateString(chosenOn) || chosenOn !== today) return undefined;
  return date;
}

export function setSelectedDateCookie(date: string, chosenOn: string) {
  if (!isDateString(date) || !isDateString(chosenOn)) return;
  const value = encodeSelectedDate(date, chosenOn);
  document.cookie = `${SELECTED_DATE_COOKIE}=${value}; path=/; max-age=${ONE_YEAR_SECONDS}; samesite=lax`;
}
