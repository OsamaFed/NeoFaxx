import assert from "node:assert/strict";
import test, { mock } from "node:test";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import { db } from "../src/config/db.js";
import { loginWithGoogle } from "../src/services/authService.js";

process.env.JWT_SECRET ||= "google-link-test-secret";
process.env.JWT_REFRESH_SECRET ||= "google-link-refresh-test-secret";

test("an already-linked Google account signs in with its current session version", async (t) => {
  t.after(() => mock.restoreAll());
  mock.method(OAuth2Client.prototype, "verifyIdToken", async () => ({
    getPayload: () => ({ sub: "linked-subject", email: "linked@example.com", email_verified: true }),
  }));
  mock.method(db, "oneOrNone", async (sql) => {
    if (sql.includes("oauth_accounts")) return { user_id: 42 };
    if (sql.includes("FROM users")) {
      return { id: 42, email: "linked@example.com", name: "Linked", password: null, session_version: 3 };
    }
    return null;
  });

  const result = await loginWithGoogle("token");

  assert.equal(result.user.id, 42);
  assert.equal(result.isNewUser, false);
  assert.equal(jwt.verify(result.token, process.env.JWT_SECRET).version, 3);
  assert.equal(jwt.verify(result.refreshToken, process.env.JWT_REFRESH_SECRET).version, 3);
});

test("Google linking requires the existing password and preserves the account", async (t) => {
  t.after(() => mock.restoreAll());
  const hash = await bcrypt.hash("password123", 4);
  const lookups = [];
  let links = 0;
  mock.method(OAuth2Client.prototype, "verifyIdToken", async () => ({ getPayload: () => ({ sub: "subject", email: " User@Example.com ", email_verified: true }) }));
  mock.method(db, "oneOrNone", async (sql, params) => {
    if (sql.includes("oauth_accounts")) return null;
    if (sql.includes("FROM users WHERE email")) { lookups.push(params[0]); return { id: 42, email: params[0], name: "User", password: hash }; }
    return null;
  });
  mock.method(db, "tx", async handler => handler({
    oneOrNone: async (sql, params) => {
      assert.match(sql, /password = \$3.*FOR UPDATE/);
      assert.equal(params[1], "user@example.com");
      assert.equal(params[2], hash);
      return { id: 42 };
    },
    result: async () => { links++; return { rowCount: 1 }; },
  }));
  await assert.rejects(loginWithGoogle("token"), e => e.code === "GOOGLE_LINK_PASSWORD_REQUIRED");
  await assert.rejects(loginWithGoogle("token", "wrong"), e => e.code === "GOOGLE_LINK_PASSWORD_INVALID");
  assert.equal(links, 0);
  const result = await loginWithGoogle("token", "password123");
  assert.equal(result.user.id, 42);
  assert.equal(links, 1);
  assert.deepEqual(lookups, Array(3).fill("user@example.com"));
});
