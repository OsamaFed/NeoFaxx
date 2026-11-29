import { classifyRefreshResponse, isOkResponse, type RefreshOutcome } from "./authRefresh.ts";

export type ProbeResponse = { status: number; json: () => Promise<unknown> };

export type SessionRecoveryInput = {
  next: string;
  currentToken?: string;
  refreshToken?: string;
  refresh: (refreshToken: string) => Promise<ProbeResponse>;
  me: (token: string) => Promise<ProbeResponse>;
};

export type SessionRecoveryHandlers = {
  setSessionCookie: (token: string, refreshToken: string) => Promise<void>;
  deleteSessionCookie: () => Promise<void>;
};

export async function runSessionRecovery(
  input: SessionRecoveryInput,
  handlers: SessionRecoveryHandlers
): Promise<{ location: string }> {
  const { next, currentToken, refreshToken, refresh, me } = input;

  if (!refreshToken) {
    await handlers.deleteSessionCookie();
    return { location: "/login" };
  }

  // A parallel request may already have written a valid rotated pair.
  if (currentToken) {
    try {
      if (isOkResponse(await me(currentToken))) {
        return { location: next };
      }
    } catch {
      // No verdict from the probe: fall through and let the refresh decide.
    }
  }

  let refreshResponse: ProbeResponse;
  try {
    refreshResponse = await refresh(refreshToken);
  } catch {
    // An outage must not clear the session.
    return { location: next };
  }

  const body = await refreshResponse.json().catch(() => undefined);
  const outcome: RefreshOutcome = classifyRefreshResponse(refreshResponse.status, body);

  if (outcome.kind === "ok") {
    const { token, refreshToken: newRefreshToken } = outcome.tokens;
    await handlers.setSessionCookie(token, newRefreshToken);

    // Stop recovery loops when even a newly minted pair cannot be verified.
    let mintedAccepted = false;
    try {
      mintedAccepted = isOkResponse(await me(token));
    } catch {
      mintedAccepted = false;
    }
    if (mintedAccepted) {
      return { location: next };
    }

    await handlers.deleteSessionCookie();
    return { location: "/login" };
  }

  if (outcome.kind === "rejected") {
    await handlers.deleteSessionCookie();
    return { location: "/login" };
  }

  return { location: next };
}
