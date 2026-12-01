import assert from "node:assert/strict";
import test from "node:test";

import {
  classifyRefreshResponse,
  runSessionProbe,
  shouldClearSession,
  type ProbeResponse,
} from "../lib/server/authRefresh.ts";

function reply(status: number, body?: unknown): ProbeResponse {
  return { status, json: async () => body };
}

function networkError(): never {
  throw new Error("connect ECONNREFUSED");
}

test("a valid 200 refresh returns the pair", () => {
  assert.deepEqual(
    classifyRefreshResponse(200, { data: { token: "access", refreshToken: "refresh" } }),
    { kind: "ok", tokens: { token: "access", refreshToken: "refresh" } }
  );
});

test("a malformed or token-less 200 is unreachable, not a rejection", () => {
  for (const body of [
    { data: null },
    { data: {} },
    { data: { token: "access" } },
    { data: { refreshToken: "refresh" } },
    {},
    null,
    "<html>captive portal</html>",
  ]) {
    assert.deepEqual(classifyRefreshResponse(200, body), { kind: "unreachable" });
  }
});

test("401/403 are rejections; throttling, server errors and redirects are unreachable", () => {
  for (const status of [401, 403]) {
    assert.deepEqual(classifyRefreshResponse(status, {}), { kind: "rejected" });
  }
  for (const status of [408, 429, 500, 502, 503, 302]) {
    assert.deepEqual(classifyRefreshResponse(status, {}), { kind: "unreachable" });
  }
});

test("a stale 401 clears only the token it was issued for", () => {
  assert.equal(shouldClearSession("old", "old"), true);
  assert.equal(shouldClearSession("new", "old"), false);
  assert.equal(shouldClearSession(undefined, "old"), false);
});

test("a rejected access token is recovered through a valid refresh token", async () => {
  let refreshCalls = 0;
  const state = await runSessionProbe({
    token: "rejected-access",
    refreshToken: "valid-refresh",
    requestMe: async () => reply(401),
    requestRefresh: async () => {
      refreshCalls += 1;
      return reply(200, { data: { token: "new-access", refreshToken: "new-refresh" } });
    },
  });

  assert.deepEqual(state, { status: "refreshable" });
  assert.equal(refreshCalls, 1);
});

test("a rejected access token with no refresh token is unauthenticated", async () => {
  const state = await runSessionProbe({
    token: "rejected-access",
    requestMe: async () => reply(401),
    requestRefresh: async () => {
      throw new Error("must not be called");
    },
  });

  assert.deepEqual(state, { status: "unauthenticated" });
});

test("a refresh rejection ends the session", async () => {
  for (const status of [401, 403]) {
    const state = await runSessionProbe({
      token: "rejected-access",
      refreshToken: "dead-refresh",
      requestMe: async () => reply(401),
      requestRefresh: async () => reply(status),
    });
    assert.deepEqual(state, { status: "unauthenticated" });
  }
});

test("a refresh network error stays unreachable", async () => {
  const state = await runSessionProbe({
    token: "rejected-access",
    refreshToken: "refresh",
    requestMe: async () => reply(401),
    requestRefresh: async () => networkError(),
  });

  assert.deepEqual(state, { status: "unreachable" });
});

test("a refresh 429/5xx/malformed 200 stays unreachable", async () => {
  for (const response of [
    reply(429),
    reply(500),
    reply(502),
    reply(200, { data: null }),
    reply(200, { data: { token: "only-one" } }),
    reply(200, "<html>"),
  ]) {
    const state = await runSessionProbe({
      token: "rejected-access",
      refreshToken: "refresh",
      requestMe: async () => reply(401),
      requestRefresh: async () => response,
    });
    assert.deepEqual(state, { status: "unreachable" });
  }
});

test("an unreachable access-token probe does not attempt a refresh", async () => {
  let refreshCalls = 0;
  const state = await runSessionProbe({
    token: "access",
    refreshToken: "refresh",
    requestMe: async () => networkError(),
    requestRefresh: async () => {
      refreshCalls += 1;
      return reply(200, { data: { token: "a", refreshToken: "r" } });
    },
  });

  assert.deepEqual(state, { status: "unreachable" });
  assert.equal(refreshCalls, 0);
});

test("an access-token 429/5xx stays unreachable", async () => {
  for (const status of [429, 500, 503]) {
    const state = await runSessionProbe({
      token: "access",
      refreshToken: "refresh",
      requestMe: async () => reply(status),
      requestRefresh: async () => reply(401),
    });
    assert.deepEqual(state, { status: "unreachable" });
  }
});

test("a valid access token is authenticated", async () => {
  const state = await runSessionProbe({
    token: "access",
    requestMe: async () => reply(200, { data: { id: 1 } }),
    requestRefresh: async () => {
      throw new Error("must not be called");
    },
  });

  assert.deepEqual(state, { status: "authenticated" });
});

test("the account-gone 404 is unauthenticated, a bare 404 is unreachable", async () => {
  const gone = await runSessionProbe({
    token: "access",
    requestMe: async () => reply(404, { message: "User profile not found" }),
    requestRefresh: async () => reply(401),
  });
  assert.deepEqual(gone, { status: "unauthenticated" });

  const bare = await runSessionProbe({
    token: "access",
    refreshToken: "refresh",
    requestMe: async () => reply(404),
    requestRefresh: async () => reply(401),
  });
  assert.deepEqual(bare, { status: "unreachable" });
});

test("missing cookies: refresh-only is unreachable, neither is unauthenticated", async () => {
  const refreshOnly = await runSessionProbe({
    refreshToken: "refresh",
    requestMe: async () => reply(200),
    requestRefresh: async () => reply(200),
  });
  assert.deepEqual(refreshOnly, { status: "unreachable" });

  const neither = await runSessionProbe({
    requestMe: async () => reply(200),
    requestRefresh: async () => reply(200),
  });
  assert.deepEqual(neither, { status: "unauthenticated" });
});
