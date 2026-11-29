export type RefreshTokens = { token: string; refreshToken: string };

// Only "rejected" ends a session; "unreachable" must preserve its cookies.
export type RefreshOutcome =
  | { kind: "ok"; tokens: RefreshTokens }
  | { kind: "rejected" }
  | { kind: "unreachable" };

export type SessionState =
  | { status: "authenticated" }
  | { status: "unauthenticated" }
  | { status: "unreachable" }
  // Refresh succeeded; a route handler must persist the pair outside render.
  | { status: "refreshable" };

export type ProbeResponse = { status: number; json: () => Promise<unknown> };

export const isOkResponse = (response: ProbeResponse): boolean =>
  response.status >= 200 && response.status < 300;

export function refreshRequestInit(refreshToken: string): RequestInit {
  return {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refreshedToken: refreshToken }),
    cache: "no-store",
  };
}

function tokenPair(body: unknown): RefreshTokens | null {
  const data =
    body !== null && typeof body === "object"
      ? (body as { data?: unknown }).data
      : undefined;
  if (data === null || typeof data !== "object") return null;

  const { token, refreshToken } = data as { token?: unknown; refreshToken?: unknown };
  if (typeof token !== "string" || typeof refreshToken !== "string" || !token || !refreshToken) {
    return null;
  }
  return { token, refreshToken };
}

export function classifyRefreshResponse(status: number, body: unknown): RefreshOutcome {
  if (status === 401 || status === 403) return { kind: "rejected" };
  if (status < 200 || status >= 300) return { kind: "unreachable" };

  // A malformed 200 is not evidence that the session ended.
  const tokens = tokenPair(body);
  return tokens ? { kind: "ok", tokens } : { kind: "unreachable" };
}

// A stale rejection must not delete a pair rotated by a concurrent request.
export function shouldClearSession(
  currentRefreshToken: string | undefined,
  attemptedRefreshToken: string
): boolean {
  return currentRefreshToken === attemptedRefreshToken;
}

// A remaining refresh cookie without an access cookie can indicate a proxy outage, not logout.
export async function runSessionProbe({
  token,
  refreshToken,
  requestMe,
  requestRefresh,
}: {
  token?: string;
  refreshToken?: string;
  requestMe: (token: string) => Promise<ProbeResponse>;
  requestRefresh: (refreshToken: string) => Promise<ProbeResponse>;
}): Promise<SessionState> {
  if (!token) {
    return refreshToken ? { status: "unreachable" } : { status: "unauthenticated" };
  }

  let me: ProbeResponse;
  try {
    me = await requestMe(token);
  } catch {
    return { status: "unreachable" };
  }

  if (isOkResponse(me)) return { status: "authenticated" };

  // A bare proxy 404 must not be mistaken for the API's missing-account response.
  if (me.status === 404) {
    const body = (await me.json().catch(() => null)) as { message?: unknown } | null;
    return body?.message ? { status: "unauthenticated" } : { status: "unreachable" };
  }

  if (me.status === 401) {
    if (!refreshToken) return { status: "unauthenticated" };

    let refresh: ProbeResponse;
    try {
      refresh = await requestRefresh(refreshToken);
    } catch {
      return { status: "unreachable" };
    }

    const body = await refresh.json().catch(() => undefined);
    const outcome = classifyRefreshResponse(refresh.status, body);

    if (outcome.kind === "ok") return { status: "refreshable" };
    return outcome.kind === "rejected"
      ? { status: "unauthenticated" }
      : { status: "unreachable" };
  }

  return { status: "unreachable" };
}
