import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import test, { mock } from "node:test";
import { getDatabase } from "../../src/config/pgPromise.js";
import { runMigrations } from "../../src/db/migrate.js";
import { TEST_DATABASE_URL, withDisposableSchema } from "./helpers.js";

const skip = TEST_DATABASE_URL ? false : "TEST_DATABASE_URL is not set";

test("password reset serializes with refresh rotation and legacy same-second tokens cannot cross it", { skip }, async () => {
  await withDisposableSchema(async ({ schema, query }) => {
    await runMigrations({ databaseUrl: TEST_DATABASE_URL, schema });
    await query(`INSERT INTO "${schema}".users (name, email, password) VALUES ('Test', 'race@example.com', 'old')`);
    const isolated = getDatabase(TEST_DATABASE_URL);
    // db.js builds its pool from DATABASE_URL at import time. CI sets only
    // TEST_DATABASE_URL for this step, so point the ambient variable at the
    // disposable database before the dynamic import. The test mocks db.tx to
    // run against `isolated` anyway; this just lets the module load.
    const previousDatabaseUrl = process.env.DATABASE_URL;
    process.env.DATABASE_URL = TEST_DATABASE_URL;
    let db;
    try {
      ({ db } = await import("../../src/config/db.js"));
    } finally {
      if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
      else process.env.DATABASE_URL = previousDatabaseUrl;
    }
    const { rotateRefreshToken } = await import("../../src/repositories/tokenRepository.js");
    process.env.TOKEN_REPLAY_ENCRYPTION_KEY ||= randomBytes(32).toString("base64");
    let rotationPid;
    let resetPid;
    let release;
    const releaseReset = new Promise(resolve => { release = resolve; });
    let locked;
    const resetLocked = new Promise(resolve => { locked = resolve; });
    // db and isolated now share the same cached Database object, so capture
    // the original tx before mocking it; calling isolated.tx inside the mock
    // would call the mock again and recurse forever.
    const originalTx = db.tx.bind(db);
    mock.method(db, "tx", handler => originalTx(async t => {
      await t.none(`SET LOCAL search_path TO "${schema}"`);
      rotationPid = (await t.one('SELECT pg_backend_pid() AS pid')).pid;
      return handler(t);
    }));
    try {
      const reset = originalTx(async t => {
        resetPid = (await t.one('SELECT pg_backend_pid() AS pid')).pid;
        await t.none(`UPDATE "${schema}".users SET session_version = session_version + 1, password_changed_at = now() WHERE id = 1`);
        locked();
        await releaseReset;
      });
      await resetLocked;
      let minted = false;
      const rotation = rotateRefreshToken("race-jti", new Date(Date.now() + 60000), () => {
        minted = true;
        return { token: "access", refreshToken: "refresh" };
      }, { userId: 1, version: 0, legacy: false, iat: Math.floor(Date.now() / 1000) });
      // Observe the actual database wait, not just entry into a transaction.
      // Without the row lock, rotation can finish while reset is uncommitted.
      let blocked = false;
      const deadline = Date.now() + 5000;
      try {
        while (Date.now() < deadline) {
          if (rotationPid) {
            const row = await isolated.one(
              'SELECT $2::int = ANY(pg_blocking_pids($1::int)) AS blocked',
              [rotationPid, resetPid],
            );
            if (row.blocked) { blocked = true; break; }
          }
          await setTimeout(10);
        }
      } finally {
        release();
        await reset;
      }
      assert.equal(await rotation, null);
      assert.equal(blocked, true, 'refresh must wait for the password-reset row lock');
      assert.equal(minted, false);
      const user = (await query(`SELECT session_version, password_changed_at FROM "${schema}".users WHERE id = 1`))[0];
      assert.equal(user.session_version, 1);
      assert.equal(await rotateRefreshToken("same-second", new Date(Date.now() + 60000), () => { throw new Error("must not mint"); }, {
        userId: 1, version: 1, legacy: true, iat: Math.floor(new Date(user.password_changed_at).getTime() / 1000),
      }), null);
    } finally {
      release();
      mock.restoreAll();
      // isolated uses the shared pool from getDatabase(); do not end it here.
    }
  });
});
