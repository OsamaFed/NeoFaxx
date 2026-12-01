import "server-only";

import { cookies } from "next/headers";
import { deleteSessionCookieIfMatches, getToken, setSessionCookie } from "@/lib/server/session";
import { classifyRefreshResponse, refreshRequestInit, type RefreshTokens } from "@/lib/server/authRefresh";
import { REFRESH_TOKEN_COOKIE, apiBaseUrl } from "@/lib/server/sessionConstants";

const API_URL = apiBaseUrl();

if (!process.env.API_URL) {
  throw new Error("API_URL is not configured");
}

// Coalesce rotating-token exchanges per session; a shared promise would leak tokens across users.
const inFlightRefreshes = new Map<string, Promise<RefreshTokens | null>>();

async function requestRefresh(refreshToken: string): Promise<RefreshTokens | null> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/auth/refresh`, refreshRequestInit(refreshToken));
  } catch {
    return null;
  }

  const body = await response.json().catch(() => undefined);
  const outcome = classifyRefreshResponse(response.status, body);

  if (outcome.kind === "ok") return outcome.tokens;

  if (outcome.kind === "rejected") {
    await deleteSessionCookieIfMatches(refreshToken);
  }

  // Outages and malformed responses must not clear a valid session.
  return null;
}

async function tryRefresh(): Promise<string | null> {
  const cookieStore = await cookies();
  const refreshToken = cookieStore.get(REFRESH_TOKEN_COOKIE)?.value;
  if (!refreshToken) return null;

  let inFlight = inFlightRefreshes.get(refreshToken);

  if (!inFlight) {
    inFlight = requestRefresh(refreshToken)
      .then(async (result) => {
        if (result) await setSessionCookie(result.token, result.refreshToken);
        return result;
      })
      .catch(() => null)
      .finally(() => {
        inFlightRefreshes.delete(refreshToken);
      });

    inFlightRefreshes.set(refreshToken, inFlight);
  }

  const result = await inFlight;
  return result?.token ?? null;
}

// The backend owns the per-user read cache; avoid a second cache keyed by rotating tokens.
export async function fetchApi(path: string, init: RequestInit = {}) {
  const token = await getToken();
  const headers = new Headers(init.headers);

  if (!(init.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const baseInit = { ...init, headers, cache: "no-store" as const };

  let response = await fetch(`${API_URL}${path}`, baseInit);

  if (response.status === 401) {
    const newToken = await tryRefresh();
    if (newToken) {
      headers.set("Authorization", `Bearer ${newToken}`);
      response = await fetch(`${API_URL}${path}`, { ...baseInit, headers });
    }
  }

  return response;
}

export async function readApiData<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new ApiError(body.message ?? "API request failed", body.code, body.details);
  }
  return body.data as T;
}

export class ApiError extends Error {
  code?: string;
  details?: unknown;

  constructor(message: string, code?: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.details = details;
  }
}
