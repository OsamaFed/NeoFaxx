import assert from "node:assert/strict";
import test, { mock } from "node:test";
import bcrypt from "bcrypt";
import { db } from "../src/config/db.js";
import { changeEmailService, confirmEmailChangeService } from "../src/services/authService.js";

function stubDb({ oauthLinked = false, conflict = null } = {}) {
  const calls = { writes: [], deletes: [] };
  mock.method(db, "oneOrNone", async query => {
    if (query.includes("oauth_accounts")) return oauthLinked ? { user_id: 1 } : null;
    if (query.includes("id <>")) return conflict;
    return null;
  });
  mock.method(db, "none", async (sql, params) => {
    if (sql.includes("INSERT INTO email_change_requests")) calls.writes.push(params);
    if (sql.includes("DELETE FROM email_change_requests")) calls.deletes.push(params);
  });
  return calls;
}

test("a requested email is normalized and only a hashed proof is stored; email is not updated", async t => {
  t.after(() => mock.restoreAll());
  const calls = stubDb();
  let mailed;
  assert.deepEqual(await changeEmailService(7, { newEmail: " Sam@Example.com " }, async message => { mailed = message; }), { verificationRequired: true });
  assert.equal(mailed.to, "sam@example.com");
  assert.match(mailed.code, /^\d{6}$/);
  assert.equal(calls.writes.length, 1);
  assert.equal(calls.writes[0][1], mailed.to);
  assert.equal(await bcrypt.compare(mailed.code, calls.writes[0][2]), true);
});

test("taken and Google-linked email changes are rejected without mail or writes", async t => {
  t.after(() => mock.restoreAll());
  let calls = stubDb({ conflict: { id: 99 } });
  await assert.rejects(changeEmailService(7, { newEmail: "taken@example.com" }), e => e.status === 409);
  assert.equal(calls.writes.length, 0);
  mock.restoreAll();
  calls = stubDb({ oauthLinked: true });
  await assert.rejects(changeEmailService(7, { newEmail: "sam@example.com" }), e => e.status === 400);
  assert.equal(calls.writes.length, 0);
});

test("failed delivery removes only the failed code", async t => {
  t.after(() => mock.restoreAll());
  const calls = stubDb();
  await assert.rejects(changeEmailService(7, { newEmail: "new@example.com" }, async () => { throw new Error("outage"); }), /outage/);
  assert.deepEqual(calls.deletes, [[7, calls.writes[0][2]]]);
});

test("confirmation consumes proof and maps a concurrent uniqueness conflict", async t => {
  t.after(() => mock.restoreAll());
  const hash = await bcrypt.hash("123456", 4);
  let deleted = 0;
  mock.method(db, "tx", async handler => handler({
    oneOrNone: async sql => sql.includes("SELECT id FROM users") ? { id: 7 } : sql.includes("SELECT * FROM email_change_requests") ? { code_hash: hash, new_email: "new@example.com" } : { id: 7, email: "new@example.com" },
    none: async sql => { if (sql.includes("DELETE FROM email_change_requests")) deleted++; },
  }));
  await assert.rejects(confirmEmailChangeService(7, { code: "000000" }), e => e.status === 400);
  assert.equal(deleted, 0);
  assert.equal((await confirmEmailChangeService(7, { code: "123456" })).email, "new@example.com");
  assert.equal(deleted, 1);
  mock.restoreAll();
  mock.method(db, "tx", async () => { throw Object.assign(new Error("duplicate"), { code: "23505" }); });
  await assert.rejects(confirmEmailChangeService(7, { code: "123456" }), e => e.status === 409);
});
