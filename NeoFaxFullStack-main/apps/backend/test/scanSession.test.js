import assert from "node:assert/strict";
import test from "node:test";
import { after } from "node:test";
import { createScanSessionId, normalizeSessionId } from "../src/utils/scanSession.js";

const originalSecret = process.env.JWT_SECRET;
process.env.JWT_SECRET = "test-scan-session-secret";

after(() => {
  if (originalSecret === undefined) delete process.env.JWT_SECRET;
  else process.env.JWT_SECRET = originalSecret;
});

test("scan session id is stable for the same authenticated access token", () => {
  const user = { userId: 42, jti: "access-token-jti" };
  assert.equal(createScanSessionId(user), createScanSessionId({ ...user }));
});

test("scan session ids do not collide across users or access tokens", () => {
  const first = createScanSessionId({ userId: 42, jti: "access-token-jti" });
  assert.notEqual(first, createScanSessionId({ userId: 43, jti: "access-token-jti" }));
  assert.notEqual(first, createScanSessionId({ userId: 42, jti: "another-jti" }));
});

test("an incomplete identity produces no session id", () => {
  assert.equal(createScanSessionId({ userId: 42 }), null);
  assert.equal(createScanSessionId({ jti: "access-token-jti" }), null);
  assert.equal(createScanSessionId(null), null);
});

test("session ids are bounded to OpenRouter's 256 character limit", () => {
  assert.equal(normalizeSessionId("a".repeat(64)), "a".repeat(64));
  assert.equal(normalizeSessionId(""), null);
  assert.equal(normalizeSessionId("a".repeat(257)), null);
  assert.equal(normalizeSessionId(42), null);
});
