import assert from "node:assert/strict";
import test from "node:test";

import { runSessionRecovery, type ProbeResponse } from "../lib/server/sessionRecovery.ts";

function probe(status: number, body?: unknown): ProbeResponse {
  return { status, json: async () => body };
}

function makeHandlers() {
  const calls: { set?: unknown; deleted: boolean } = { deleted: false };
  const handlers = {
    setSessionCookie: async (token: string, refreshToken: string) => {
      calls.set = { token, refreshToken };
    },
    deleteSessionCookie: async () => {
      calls.deleted = true;
    },
  };
  return { calls, handlers };
}

test("already-valid access token redirects to next without refreshing", async () => {
  const { calls, handlers } = makeHandlers();
  let refreshCalls = 0;

  const result = await runSessionRecovery(
    {
      next: "/dashboard",
      currentToken: "good-access",
      refreshToken: "good-refresh",
      me: async () => probe(200, { data: { id: 1 } }),
      refresh: async () => {
        refreshCalls += 1;
        return probe(200, { data: { token: "should-not-be-used", refreshToken: "x" } });
      },
    },
    handlers
  );

  assert.deepEqual(result, { location: "/dashboard" });
  assert.equal(refreshCalls, 0);
  assert.equal(calls.set, undefined);
  assert.equal(calls.deleted, false);
});

test("rejected access token with a valid refresh token sets the new pair and continues", async () => {
  const { calls, handlers } = makeHandlers();

  const result = await runSessionRecovery(
    {
      next: "/dashboard",
      currentToken: "dead-access",
      refreshToken: "live-refresh",
      me: async (token) =>
        token === "dead-access" ? probe(401) : probe(200, { data: { id: 1 } }),
      refresh: async (refreshToken) =>
        refreshToken === "live-refresh"
          ? probe(200, { data: { token: "new-access", refreshToken: "new-refresh" } })
          : probe(401),
    },
    handlers
  );

  assert.deepEqual(result, { location: "/dashboard" });
  assert.deepEqual(calls.set, { token: "new-access", refreshToken: "new-refresh" });
  assert.equal(calls.deleted, false);
});

test("revoked refresh token clears the session and goes to /login", async () => {
  const { calls, handlers } = makeHandlers();

  const result = await runSessionRecovery(
    {
      next: "/dashboard",
      currentToken: "dead-access",
      refreshToken: "revoked-refresh",
      me: async () => probe(401),
      refresh: async () => probe(401),
    },
    handlers
  );

  assert.deepEqual(result, { location: "/login" });
  assert.equal(calls.deleted, true);
  assert.equal(calls.set, undefined);
});

test("API unreachable during recovery continues to next and keeps the cookies", async () => {
  const { calls, handlers } = makeHandlers();

  const result = await runSessionRecovery(
    {
      next: "/dashboard",
      currentToken: "dead-access",
      refreshToken: "live-refresh",
      me: async () => probe(401),
      refresh: async () => {
        throw new Error("connect ECONNREFUSED");
      },
    },
    handlers
  );

  assert.deepEqual(result, { location: "/dashboard" });
  assert.equal(calls.deleted, false);
});

test("newly issued token rejected by /auth/me clears the session and goes to /login", async () => {
  const { calls, handlers } = makeHandlers();

  const result = await runSessionRecovery(
    {
      next: "/dashboard",
      currentToken: "dead-access",
      refreshToken: "live-refresh",
      me: async () => probe(401),
      refresh: async (refreshToken) =>
        refreshToken === "live-refresh"
          ? probe(200, { data: { token: "new-access", refreshToken: "new-refresh" } })
          : probe(401),
    },
    handlers
  );

  assert.deepEqual(result, { location: "/login" });
  assert.equal(calls.deleted, true);
  assert.deepEqual(calls.set, { token: "new-access", refreshToken: "new-refresh" });
});

test("missing refresh token clears the session and goes to /login", async () => {
  const { calls, handlers } = makeHandlers();

  const result = await runSessionRecovery(
    {
      next: "/dashboard",
      currentToken: undefined,
      refreshToken: undefined,
      me: async () => probe(200),
      refresh: async () => probe(200),
    },
    handlers
  );

  assert.deepEqual(result, { location: "/login" });
  assert.equal(calls.deleted, true);
});
