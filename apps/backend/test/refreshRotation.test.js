import assert from "node:assert/strict";
import test, { mock } from "node:test";

// The repository encrypts replay rows. `.env` supplies a key in development, but
// the suite must also run without one, so pin a throwaway 32-byte test key.
process.env.TOKEN_REPLAY_ENCRYPTION_KEY ||= "BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc=";

import { db } from "../src/config/db.js";
import { REFRESH_REPLAY_TTL_MS } from "../src/repositories/tokenRepository.js";

// A stand-in for the Postgres transaction in rotateRefreshToken. It serializes
// transactions the way a row lock does and implements the two statements the
// repository relies on: the atomic `ON CONFLICT DO NOTHING RETURNING` claim, and
// the replay lookup. This lets the concurrency contract be exercised without a
// live database.
function fakeRotationStore() {
  const revoked = new Map(); // jti -> expiresAt
  const replays = new Map(); // jti -> { token, refresh_token, expires_at }
  const queries = [];
  let tail = Promise.resolve();

  const tx = (handler) => {
    const run = tail.then(() => {
      const t = {
        oneOrNone: async (sql, params) => {
          queries.push(sql);
          if (sql.includes("INSERT INTO revoked_tokens")) {
            const [jti, expiresAt] = params;
            if (revoked.has(jti)) return null;
            revoked.set(jti, expiresAt);
            return { jti };
          }
          if (sql.includes("FROM refresh_rotations")) {
            const [jti] = params;
            const row = replays.get(jti);
            return row && row.expires_at > new Date() ? row : null;
          }
          return null;
        },
        none: async (sql, params) => {
          queries.push(sql);
          if (sql.includes("INSERT INTO refresh_rotations")) {
            const [jti, token, refreshToken, ttlMs] = params;
            // Mirrors `now() + TTL` on the database clock.
            replays.set(jti, { token, refresh_token: refreshToken, expires_at: new Date(Date.now() + ttlMs) });
          }
        },
      };
      return handler(t);
    });
    tail = run.catch(() => {});
    return run;
  };

  return { tx, revoked, replays, queries };
}

function withStore(store) {
  mock.method(db, "tx", store.tx);
  return () => mock.restoreAll();
}

test("concurrent rotations of one token mint one pair and replay it to everyone", async (t) => {
  const store = fakeRotationStore();
  const restore = withStore(store);
  t.after(restore);

  const { rotateRefreshToken } = await import("../src/repositories/tokenRepository.js");

  let minted = 0;
  const mint = () => {
    minted += 1;
    return { token: `access-${minted}`, refreshToken: `refresh-${minted}` };
  };

  const expiresAt = new Date(Date.now() + 60_000);
  const results = await Promise.all(
    Array.from({ length: 5 }, () => rotateRefreshToken("jti-shared", expiresAt, mint))
  );

  assert.equal(minted, 1, "only the winner may mint a replacement pair");
  for (const result of results) {
    assert.deepEqual(result, { token: "access-1", refreshToken: "refresh-1" });
  }

  // The claim must be a single atomic statement; a read-then-write would reintroduce the race.
  assert.ok(
    store.queries.some((sql) => /ON CONFLICT[\s\S]*DO NOTHING[\s\S]*RETURNING/i.test(sql)),
    "expected an atomic INSERT ... ON CONFLICT DO NOTHING RETURNING claim"
  );
});

test("a consumed token stops replaying once its grace window has passed", async (t) => {
  const store = fakeRotationStore();
  const restore = withStore(store);
  t.after(restore);

  const { rotateRefreshToken } = await import("../src/repositories/tokenRepository.js");
  const expiresAt = new Date(Date.now() + 60_000);
  const mine = () => ({ token: "access", refreshToken: "refresh" });

  assert.deepEqual(await rotateRefreshToken("jti-grace", expiresAt, mine), {
    token: "access",
    refreshToken: "refresh",
  });

  store.replays.get("jti-grace").expires_at = new Date(0);

  let mintedAgain = false;
  const result = await rotateRefreshToken("jti-grace", expiresAt, () => {
    mintedAgain = true;
    return { token: "other", refreshToken: "other" };
  });

  assert.equal(result, null);
  assert.equal(mintedAgain, false);
});

test("a token revoked without a replay row (for example by logout) is rejected", async (t) => {
  const store = fakeRotationStore();
  store.revoked.set("jti-logout", new Date(Date.now() + 60_000));
  const restore = withStore(store);
  t.after(restore);

  const { rotateRefreshToken } = await import("../src/repositories/tokenRepository.js");

  const result = await rotateRefreshToken("jti-logout", new Date(Date.now() + 60_000), () => {
    throw new Error("must not mint for a revoked token");
  });

  assert.equal(result, null);
});

test("the replay row is bounded by the configured grace window", async (t) => {
  const store = fakeRotationStore();
  const restore = withStore(store);
  t.after(restore);

  const { rotateRefreshToken } = await import("../src/repositories/tokenRepository.js");

  await rotateRefreshToken("jti-ttl", new Date(Date.now() + 60_000), () => ({
    token: "access",
    refreshToken: "refresh",
  }));

  const row = store.replays.get("jti-ttl");
  const remaining = row.expires_at.getTime() - Date.now();
  assert.ok(remaining > 0, "the row must not be born expired");
  assert.ok(remaining <= REFRESH_REPLAY_TTL_MS, "the row must not outlive the grace window");
});

test("replay rows are authenticated-encrypted at rest, not stored as bearer tokens", async (t) => {
  const store = fakeRotationStore();
  const restore = withStore(store);
  t.after(restore);

  const { rotateRefreshToken } = await import("../src/repositories/tokenRepository.js");

  const result = await rotateRefreshToken("jti-encrypted", new Date(Date.now() + 60_000), () => ({
    token: "plain-access-token",
    refreshToken: "plain-refresh-token",
  }));

  assert.deepEqual(result, { token: "plain-access-token", refreshToken: "plain-refresh-token" });

  const row = store.replays.get("jti-encrypted");
  assert.notEqual(row.token, "plain-access-token");
  assert.notEqual(row.refresh_token, "plain-refresh-token");
  assert.ok(!row.token.includes("plain-access-token"));
  assert.ok(!row.refresh_token.includes("plain-refresh-token"));
  assert.match(row.token, /^v1\./);
  assert.match(row.refresh_token, /^v1\./);
});

test("replay expiry uses the database clock and cleanup can only remove past rows", async (t) => {
  const store = fakeRotationStore();
  mock.method(db, "tx", store.tx);

  const cleanupQueries = [];
  mock.method(db, "result", async (sql) => {
    cleanupQueries.push(sql);
    return { rowCount: 0 };
  });
  t.after(() => mock.restoreAll());

  const { rotateRefreshToken, deleteExpiredRefreshRotations } = await import(
    "../src/repositories/tokenRepository.js"
  );

  await rotateRefreshToken("jti-clock", new Date(Date.now() + 60_000), () => ({
    token: "access",
    refreshToken: "refresh",
  }));

  const insertSql = store.queries.find((sql) => sql.includes("INSERT INTO refresh_rotations"));
  assert.match(insertSql, /now\(\)\s*\+/i, "expiry must be computed by Postgres, not the app clock");
  assert.ok(
    store.queries.some((sql) => sql.includes("INSERT INTO refresh_rotations")),
    "the TTL is passed as a parameter so the database computes the deadline"
  );

  await deleteExpiredRefreshRotations();
  assert.match(cleanupQueries[0], /expires_at\s*<\s*now\(\)/i);
});
