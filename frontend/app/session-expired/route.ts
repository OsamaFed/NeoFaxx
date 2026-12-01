import { NextResponse } from "next/server";
import { refreshRequestInit } from "@/lib/server/authRefresh";
import { runSessionRecovery } from "@/lib/server/sessionRecovery";
import { deleteSessionCookie, getRefreshToken, getToken, setSessionCookie } from "@/lib/server/session";
import { apiBaseUrl } from "@/lib/server/sessionConstants";

const API_URL = apiBaseUrl();

function redirect(location: string) {
  return new NextResponse(null, {
    status: 307,
    headers: { Location: location, "Cache-Control": "no-store" },
  });
}

// Only same-origin paths are honoured: "//host" and "/\host" are treated as
// off-site by some browsers, so they fall back to the dashboard.
function safeNext(next: string | null) {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return "/dashboard";
  }
  return next;
}

// The single place a session cookie is written or cleared after a rejection.
// Server Components cannot do either while rendering, and a proxy request may
// still be carrying a refresh token that another response already rotated to a
// newer pair. Reading the browser's current cookies here means a stale 401 can
// never delete the valid replacement: if the current token is good, refresh it;
// only a decisive 401/403 on the current token clears the session.
//
// A GET is safe: it only touches the caller's own session, and running it with
// nothing to recover is a no-op that ends at /login.
export async function GET(request: Request) {
  const next = safeNext(new URL(request.url).searchParams.get("next"));
  const currentToken = await getToken();
  const refreshToken = await getRefreshToken();

  const result = await runSessionRecovery(
    {
      next,
      currentToken,
      refreshToken,
      refresh: (token) =>
        fetch(`${API_URL}/auth/refresh`, refreshRequestInit(token)),
      me: (token) =>
        fetch(`${API_URL}/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        }),
    },
    { setSessionCookie, deleteSessionCookie }
  );

  return redirect(result.location);
}
