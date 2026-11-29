import assert from "node:assert/strict";
import test, { mock } from "node:test";

import { db } from "../src/config/db.js";

// tokenRepository talks to the database on import via `db`. We swap the two
// query methods it uses so we can assert how often it reaches Postgres without
// needing a live database. `db` is a callable proxy object, so overriding the
// method properties is enough.
function stubDb({ oneOrNone, none } = {}) {
  mock.method(db, "oneOrNone", oneOrNone ?? (async () => null));
  mock.method(db, "none", none ?? (async () => null));
}

test("a revoked token is answered from memory without re-querying", async (t) => {
  const { isTokenRevoked } = await import("../src/repositories/tokenRepository.js");
  t.afterEach(() => mock.restoreAll());

  const expiresAt = new Date(Date.now() + 60_000);
  let calls = 0;
  stubDb({
    oneOrNone: async () => {
      calls += 1;
      return { expires_at: expiresAt };
    },
  });

  assert.equal(await isTokenRevoked("live-jti"), true);
  assert.equal(await isTokenRevoked("live-jti"), true);
  assert.equal(await isTokenRevoked("live-jti"), true);

  // Only the first lookup should have hit Postgres.
  assert.equal(calls, 1);
});

test("a token that is not revoked always reaches the database", async (t) => {
  const { isTokenRevoked } = await import("../src/repositories/tokenRepository.js");
  t.afterEach(() => mock.restoreAll());

  let calls = 0;
  stubDb({
    oneOrNone: async () => {
      calls += 1;
      return null; // not revoked
    },
  });

  assert.equal(await isTokenRevoked("fresh-jti"), false);
  assert.equal(await isTokenRevoked("fresh-jti"), false);

  // Negatives are never cached, so a token that gets revoked later is still
  // detected on the next request.
  assert.equal(calls, 2);
});

test("an expired revocation row falls through to the database and is not held", async (t) => {
  const { isTokenRevoked } = await import("../src/repositories/tokenRepository.js");
  t.afterEach(() => mock.restoreAll());

  const expired = new Date(Date.now() - 1000);
  let calls = 0;
  stubDb({
    oneOrNone: async () => {
      calls += 1;
      return { expires_at: expired };
    },
  });

  // The row exists but the token is past its exp, so we still report revoked
  // (the row is authoritative) but we do not keep it in memory.
  assert.equal(await isTokenRevoked("stale-jti"), true);
  assert.equal(await isTokenRevoked("stale-jti"), true);
  assert.equal(calls, 2);
});

test("a failed revocation write is not cached as a success", async (t) => {
  t.after(() => mock.restoreAll());
  const { revokeToken, isTokenRevoked } = await import("../src/repositories/tokenRepository.js");
  let reads = 0;
  stubDb({
    none: async () => { throw new Error("database unavailable"); },
    oneOrNone: async () => { reads++; return null; },
  });
  await assert.rejects(revokeToken("failed-revocation-test", new Date(Date.now() + 60000)), /database unavailable/);
  assert.equal(await isTokenRevoked("failed-revocation-test"), false);
  assert.equal(reads, 1);
});
