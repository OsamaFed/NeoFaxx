import assert from "node:assert/strict";
import test, { mock } from "node:test";
import jwt from "jsonwebtoken";

process.env.JWT_SECRET ||= "auth-middleware-test-secret";
process.env.JWT_REFRESH_SECRET ||= "auth-middleware-refresh-test-secret";

import { db } from "../src/config/db.js";
import { authenticateToken } from "../src/middleware/auth.js";
import { logoutService } from "../src/services/authService.js";

function requestFor(token) {
  return { headers: { authorization: `Bearer ${token}` } };
}

function response() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

test("an access token with a stale session version is rejected", async (t) => {
  t.after(() => mock.restoreAll());
  mock.method(db, "oneOrNone", async (sql) => {
    if (sql.includes("FROM users")) return { id: 1, session_version: 1, password_changed_at: null };
    return null;
  });

  const token = jwt.sign(
    { userId: 1, jti: "stale-session-version", type: "access", version: 0 },
    process.env.JWT_SECRET,
  );
  const res = response();
  let nextCalled = false;

  await authenticateToken(requestFor(token), res, () => { nextCalled = true; });

  assert.equal(res.statusCode, 401);
  assert.match(res.body.message, /Session ended/);
  assert.equal(nextCalled, false);
});

test("a legacy token without a version is rejected after a password change", async (t) => {
  t.after(() => mock.restoreAll());
  mock.method(db, "oneOrNone", async (sql) => {
    if (sql.includes("FROM users")) {
      return { id: 1, session_version: 0, password_changed_at: new Date(Date.now() + 60_000) };
    }
    return null;
  });

  const token = jwt.sign(
    { userId: 1, jti: "legacy-after-password-change", type: "access" },
    process.env.JWT_SECRET,
  );
  const res = response();
  let nextCalled = false;

  await authenticateToken(requestFor(token), res, () => { nextCalled = true; });

  assert.equal(res.statusCode, 401);
  assert.match(res.body.message, /Session ended/);
  assert.equal(nextCalled, false);
});

test("a current access token passes and reaches the route", async (t) => {
  t.after(() => mock.restoreAll());
  mock.method(db, "oneOrNone", async (sql) => {
    if (sql.includes("FROM users")) return { id: 1, session_version: 4, password_changed_at: null };
    return null;
  });

  const token = jwt.sign(
    { userId: 1, jti: "current-session-version", type: "access", version: 4 },
    process.env.JWT_SECRET,
  );
  const req = requestFor(token);
  const res = response();
  let nextCalled = false;

  await authenticateToken(req, res, () => { nextCalled = true; });

  assert.equal(res.statusCode, 200);
  assert.equal(nextCalled, true);
  assert.equal(req.user.userId, 1);
});

test("logout propagates a failed refresh-token revocation", async (t) => {
  t.after(() => mock.restoreAll());
  mock.method(db, "none", async () => {
    throw new Error("database unavailable");
  });

  await assert.rejects(
    logoutService(
      { userId: 1, jti: "logout-access-jti", exp: Math.floor(Date.now() / 1000) + 60 },
      undefined,
    ),
    /database unavailable/,
  );
});
