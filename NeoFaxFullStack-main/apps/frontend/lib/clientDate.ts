import { isDateString } from "@/lib/utils";

// Use the browser's calendar day, not the server's timezone.
export const CLIENT_DATE_COOKIE = "clientDate";

const ONE_DAY_SECONDS = 60 * 60 * 24;

export function setClientDateCookie(date: string) {
  if (!isDateString(date)) return;
  document.cookie = `${CLIENT_DATE_COOKIE}=${date}; path=/; max-age=${ONE_DAY_SECONDS}; samesite=lax`;
}
