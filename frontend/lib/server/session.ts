import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import {
  classifyRefreshResponse,
  refreshRequestInit,
  runSessionProbe,
  shouldClearSession,
  type SessionState,
} from "@/lib/server/authRefresh";
import { CLIENT_DATE_COOKIE } from "@/lib/date/clientDate";
import { decodeSelectedDate, SELECTED_DATE_COOKIE } from "@/lib/date/selectedDate";
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_MAX_AGE,
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_MAX_AGE,
  SESSION_COOKIE_OPTIONS,
  apiBaseUrl,
} from "@/lib/server/sessionConstants";

const API_URL = apiBaseUrl();

// Action-only: unlike readSession, this may persist a refreshed pair directly.
const verifySessionImpl = async (): Promise<"authenticated" | "rejected" | "unreachable"> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;

  if (!token && !refreshToken) {
    return "rejected";
  }

  if (token) {
    try {
      const res = await fetch(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      });
      if (res.ok) {
        return "authenticated";
      }
      if (res.status !== 401 && res.status !== 403) return "unreachable";
    } catch {
      return "unreachable";
    }
  }

  if (refreshToken) {
    try {
      const refreshRes = await fetch(`${API_URL}/auth/refresh`, refreshRequestInit(refreshToken));

      const refreshBody = await refreshRes.json().catch(() => undefined);
      const outcome = classifyRefreshResponse(refreshRes.status, refreshBody);

      if (outcome.kind === "ok") {
        const { token: newToken, refreshToken: newRefreshToken } = outcome.tokens;
        await setSessionCookie(newToken, newRefreshToken);
        const meRes = await fetch(`${API_URL}/auth/me`, {
          headers: { Authorization: `Bearer ${newToken}` },
          cache: "no-store",
        });
        if (meRes.ok) {
          return "authenticated";
        }
        return meRes.status === 401 || meRes.status === 403 ? "rejected" : "unreachable";
      }
      return outcome.kind === "rejected" ? "rejected" : "unreachable";
    } catch {
      return "unreachable";
    }
  }

  return "rejected";
};

export type { SessionState } from "@/lib/server/authRefresh";

// Render cannot write cookies. "refreshable" sends the layout to /session-expired,
// which replays the refresh within the API's grace window and persists the pair.
const readSessionImpl = async (): Promise<SessionState> => {
  const cookieStore = await cookies();
  return runSessionProbe({
    token: cookieStore.get(ACCESS_TOKEN_COOKIE)?.value,
    refreshToken: cookieStore.get(REFRESH_TOKEN_COOKIE)?.value,
    requestMe: (token) =>
      fetch(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
      }),
    requestRefresh: (refreshToken) =>
      fetch(`${API_URL}/auth/refresh`, refreshRequestInit(refreshToken)),
  });
};

export const verifySession = cache(verifySessionImpl);
export const readSession = cache(readSessionImpl);

export async function getClientDate(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(CLIENT_DATE_COOKIE)?.value;
}

export async function getTodayDateString(fallback: () => string): Promise<string> {
  const reported = await getClientDate();
  if (reported && /^\d{4}-\d{2}-\d{2}$/.test(reported)) return reported;
  return fallback();
}

export async function getSelectedDate(today: string): Promise<string | undefined> {
  const cookieStore = await cookies();
  return decodeSelectedDate(cookieStore.get(SELECTED_DATE_COOKIE)?.value, today);
}

export async function setSessionCookie(token: string, refreshToken: string) {
  const cookieStore = await cookies();

  cookieStore.set(ACCESS_TOKEN_COOKIE, token, {
    ...SESSION_COOKIE_OPTIONS,
    maxAge: ACCESS_TOKEN_MAX_AGE,
  });

  cookieStore.set(REFRESH_TOKEN_COOKIE, refreshToken, {
    ...SESSION_COOKIE_OPTIONS,
    maxAge: REFRESH_TOKEN_MAX_AGE,
  });
}

export async function getToken() {
  const cookieStore = await cookies();
  return cookieStore.get(ACCESS_TOKEN_COOKIE)?.value;
}

export async function getRefreshToken() {
  const cookieStore = await cookies();
  return cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
}

export async function deleteSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(ACCESS_TOKEN_COOKIE);
  cookieStore.delete(REFRESH_TOKEN_COOKIE);
}

// Preserve any newer pair written by a concurrent refresh.
export async function deleteSessionCookieIfMatches(refreshToken: string) {
  const cookieStore = await cookies();
  if (!shouldClearSession(cookieStore.get(REFRESH_TOKEN_COOKIE)?.value, refreshToken)) return false;
  cookieStore.delete(ACCESS_TOKEN_COOKIE);
  cookieStore.delete(REFRESH_TOKEN_COOKIE);
  return true;
}
