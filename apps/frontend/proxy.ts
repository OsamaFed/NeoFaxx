import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { classifyRefreshResponse, refreshRequestInit } from "@/lib/server/authRefresh";
import {
  ACCESS_TOKEN_COOKIE,
  ACCESS_TOKEN_MAX_AGE,
  ACCESS_TOKEN_REFRESH_AHEAD_SECONDS,
  REFRESH_TOKEN_COOKIE,
  REFRESH_TOKEN_MAX_AGE,
  SESSION_COOKIE_OPTIONS,
  apiBaseUrl,
} from "@/lib/server/sessionConstants";

const API_URL = apiBaseUrl();

// Refresh before render: Server Components cannot persist the rotated pair.
function needsRefresh(token: string): boolean {
  const payload = token.split(".")[1];
  if (!payload) return true;
  try {
    const normalized = payload.replace(/-/g, "+").replace(/_/g, "/");
    const { exp } = JSON.parse(atob(normalized)) as { exp?: number };
    if (typeof exp !== "number") return true;
    return exp * 1000 <= Date.now() + ACCESS_TOKEN_REFRESH_AHEAD_SECONDS * 1000;
  } catch {
    return true;
  }
}

// null ends the session; "unreachable" preserves it through outages.
type RefreshResult = { token: string; refreshToken: string } | null | "unreachable";

const inFlightRefreshes = new Map<string, Promise<RefreshResult>>();

async function requestRefresh(refreshToken: string): Promise<RefreshResult> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/auth/refresh`, refreshRequestInit(refreshToken));
  } catch {
    return "unreachable";
  }

  const body = await res.json().catch(() => undefined);
  const outcome = classifyRefreshResponse(res.status, body);

  if (outcome.kind === "ok") return outcome.tokens;
  return outcome.kind === "rejected" ? null : "unreachable";
}

// Coalesce parallel refreshes per token, never across different sessions.
async function refreshed(request: NextRequest): Promise<RefreshResult> {
  const refreshToken = request.cookies.get(REFRESH_TOKEN_COOKIE)?.value;
  if (!refreshToken) return null;

  let inFlight = inFlightRefreshes.get(refreshToken);
  if (!inFlight) {
    inFlight = requestRefresh(refreshToken).finally(() => {
      inFlightRefreshes.delete(refreshToken);
    });
    inFlightRefreshes.set(refreshToken, inFlight);
  }
  return inFlight;
}

function cookieHeaderWith(request: NextRequest, token: string, refreshToken: string): string {
  const jar = new Map<string, string>();

  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const index = trimmed.indexOf("=");
    if (index < 0) continue;
    jar.set(trimmed.slice(0, index), trimmed.slice(index + 1));
  }

  jar.set(ACCESS_TOKEN_COOKIE, token);
  jar.set(REFRESH_TOKEN_COOKIE, refreshToken);
  return Array.from(jar, ([name, value]) => `${name}=${value}`).join("; ");
}

export async function proxy(request: NextRequest) {
  const token = request.cookies.get(ACCESS_TOKEN_COOKIE)?.value;
  const pathname = request.nextUrl.pathname.toLowerCase();

  // The dashboard verifies the session and recovers refresh-only sessions.
  if (pathname === "/" && (token || request.cookies.get(REFRESH_TOKEN_COOKIE)?.value)) {
    const response = NextResponse.redirect(new URL("/dashboard", request.url), 307);
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  const isAppPage = pathname.startsWith("/dashboard") || pathname.startsWith("/goals") || pathname.startsWith("/account") || pathname.startsWith("/meals") || pathname.startsWith("/recipes");

  // A missing access cookie may still have a usable refresh cookie.
  if (isAppPage && (!token || needsRefresh(token))) {
    const session = await refreshed(request);

    // Preserve cookies during outages; the layout provides the retry screen.
    if (session === "unreachable") {
      return NextResponse.next();
    }

    if (!session) {
      // Recovery re-reads current cookies before clearing a potentially rotated pair.
      // Next's proxy adapter requires an absolute redirect URL.
      const next = `${request.nextUrl.pathname}${request.nextUrl.search}`;
      const destination = new URL("/session-expired", request.url);
      destination.searchParams.set("next", next);
      const response = NextResponse.redirect(destination, 307);
      response.headers.set("Cache-Control", "no-store");
      return response;
    }

    // Render must see the fresh pair before response cookies reach the browser.
    // Preserve non-session cookies, including the user's calendar date.
    const headers = new Headers(request.headers);
    headers.set("cookie", cookieHeaderWith(request, session.token, session.refreshToken));

    const response = NextResponse.next({ request: { headers } });
    response.cookies.set(ACCESS_TOKEN_COOKIE, session.token, {
      ...SESSION_COOKIE_OPTIONS,
      maxAge: ACCESS_TOKEN_MAX_AGE,
    });
    response.cookies.set(REFRESH_TOKEN_COOKIE, session.refreshToken, {
      ...SESSION_COOKIE_OPTIONS,
      maxAge: REFRESH_TOKEN_MAX_AGE,
    });
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/login/:path*",
    "/register/:path*",
    "/onboarding/:path*",
    "/dashboard/:path*",
    "/goals/:path*",
    "/account/:path*",
    "/meals/:path*",
    "/recipes/:path*",
  ],
};
