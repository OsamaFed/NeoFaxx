import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";

import { MIGRATIONS_DIR, MigrationError, runMigrations } from "../../src/db/migrate.js";
import {
  BN_DIR,
  TEST_DATABASE_URL,
  makeTempMigrations,
  removeTempDir,
  runCli,
  runNodeScript,
  withDisposableSchema,
} from "./helpers.js";

// These tests need a disposable PostgreSQL database. The wrapper
// (scripts/test-integration.js) already refuses unsafe targets; this skip keeps
// a bare `node --test` run harmless.
const skip = process.env.TEST_DATABASE_URL ? false : "TEST_DATABASE_URL is not set";

const APP_TABLES = [
  "email_change_requests",
  "goals",
  "meals",
  "oauth_accounts",
  "recipes",
  "refresh_rotations",
  "revoked_tokens",
  "users",
];

async function tableNames(query, schema) {
  const rows = await query(
    `SELECT table_name FROM information_schema.tables
      WHERE table_schema = $1 AND table_type = 'BASE TABLE'
      ORDER BY table_name`,
    [schema],
  );
  return rows.map((row) => row.table_name);
}

async function migrationRows(query, schema) {
  return query(`SELECT version, checksum FROM "${schema}".schema_migrations ORDER BY version`);
}

test("applies every migration to an empty schema", { skip }, async () => {
  await withDisposableSchema(async ({ schema, query }) => {
    const result = await runMigrations({ databaseUrl: TEST_DATABASE_URL, schema });

    assert.deepEqual(
      result.applied.map((migration) => migration.version),
      ["0001", "0002", "0003"],
    );
    assert.deepEqual(result.skipped, []);
    assert.deepEqual(result.missing, []);

    const tables = await tableNames(query, schema);
    for (const table of APP_TABLES) {
      assert.ok(tables.includes(table), `missing table ${table} in ${schema}`);
    }

    const columns = await query(
      `SELECT column_name FROM information_schema.columns
        WHERE table_schema = $1 AND table_name = 'users'`,
      [schema],
    );
    const columnNames = columns.map((column) => column.column_name);
    for (const column of [
      "reset_code_hash",
      "reset_expires_at",
      "reset_attempts",
      "reset_last_sent_at",
      "password_changed_at",
      "session_version",
    ]) {
      assert.ok(columnNames.includes(column), `missing users.${column}`);
    }

    const rows = await migrationRows(query, schema);
    assert.equal(rows.length, 3);
    const baselineSql = await readFile(path.join(MIGRATIONS_DIR, "0001_baseline.sql"));
    assert.equal(rows[0].version, "0001");
    assert.equal(rows[0].checksum, createHash("sha256").update(baselineSql).digest("hex"));
  });
});

test("a second run applies nothing and reports the versions as skipped", { skip }, async () => {
  await withDisposableSchema(async ({ schema, query }) => {
    await runMigrations({ databaseUrl: TEST_DATABASE_URL, schema });
    const second = await runMigrations({ databaseUrl: TEST_DATABASE_URL, schema });

    assert.deepEqual(second.applied, []);
    assert.deepEqual(second.skipped, ["0001", "0002", "0003"]);
    assert.deepEqual(second.missing, []);
    assert.equal((await migrationRows(query, schema)).length, 3);
  });
});

test("applies migrations in numeric order", { skip }, async (t) => {
  const dir = await makeTempMigrations({
    "0002_create.sql": "CREATE TABLE b (id integer);",
    "0003_insert.sql": "INSERT INTO b (id) VALUES (1);",
  });
  t.after(() => removeTempDir(dir));

  await withDisposableSchema(async ({ schema, query }) => {
    const result = await runMigrations({ databaseUrl: TEST_DATABASE_URL, dir, schema });

    assert.deepEqual(
      result.applied.map((migration) => migration.version),
      ["0002", "0003"],
    );
    const rows = await query(`SELECT count(*)::int AS count FROM "${schema}".b`);
    assert.equal(rows[0].count, 1);
  });
});

test("refuses to run when an applied migration file was edited", { skip }, async (t) => {
  const dir = await makeTempMigrations({
    "0001_first.sql": "CREATE TABLE first_table (id integer);",
  });
  t.after(() => removeTempDir(dir));

  await withDisposableSchema(async ({ schema, query }) => {
    await runMigrations({ databaseUrl: TEST_DATABASE_URL, dir, schema });

    await writeFile(path.join(dir, "0001_first.sql"), "CREATE TABLE first_table (id bigint);\n");
    await writeFile(
      path.join(dir, "0002_pending.sql"),
      "CREATE TABLE should_not_exist (id integer);",
    );

    await assert.rejects(
      runMigrations({ databaseUrl: TEST_DATABASE_URL, dir, schema }),
      (error) => {
        assert.ok(error instanceof MigrationError);
        assert.match(error.message, /checksum/i);
        return true;
      },
    );

    // Validation happens before anything pending is applied.
    const tables = await tableNames(query, schema);
    assert.ok(!tables.includes("should_not_exist"));
    assert.deepEqual(
      (await migrationRows(query, schema)).map((row) => row.version),
      ["0001"],
    );
  });
});

test("rolls a failing migration back without recording it", { skip }, async (t) => {
  const dir = await makeTempMigrations({
    "0001_base.sql": "CREATE TABLE base_table (id integer);",
    "0002_broken.sql": "CREATE TABLE half_done (id integer); SELECT 1 / 0;",
  });
  t.after(() => removeTempDir(dir));

  await withDisposableSchema(async ({ schema, query }) => {
    await assert.rejects(
      runMigrations({ databaseUrl: TEST_DATABASE_URL, dir, schema }),
      (error) => {
        assert.ok(error instanceof MigrationError);
        assert.match(error.message, /0002_broken\.sql/);
        return true;
      },
    );

    const tables = await tableNames(query, schema);
    assert.ok(tables.includes("base_table"));
    assert.ok(!tables.includes("half_done"));
    assert.deepEqual(
      (await migrationRows(query, schema)).map((row) => row.version),
      ["0001"],
    );
  });
});

test("re-running the baseline preserves existing rows", { skip }, async () => {
  await withDisposableSchema(async ({ schema, query }) => {
    await runMigrations({ databaseUrl: TEST_DATABASE_URL, schema });

    const users = await query(
      `INSERT INTO "${schema}"."users" (name, email) VALUES ($1, $2) RETURNING id`,
      ["Legacy User", "legacy@example.com"],
    );
    await query(
      `INSERT INTO "${schema}"."meals" (user_id, name, calories, protein, carbs, fat, date)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [users[0].id, "Legacy Meal", 420, 10.5, 30, 12.25, "2026-01-02"],
    );

    const second = await runMigrations({ databaseUrl: TEST_DATABASE_URL, schema });
    assert.deepEqual(second.applied, []);
    assert.deepEqual(second.skipped, ["0001", "0002", "0003"]);

    const mealRows = await query(
      `SELECT name, calories, protein::text AS protein FROM "${schema}"."meals"`,
    );
    assert.deepEqual(mealRows, [{ name: "Legacy Meal", calories: 420, protein: "10.50" }]);
    const userRows = await query(`SELECT name, email FROM "${schema}"."users"`);
    assert.deepEqual(userRows, [{ name: "Legacy User", email: "legacy@example.com" }]);
  });
});

test("serializes concurrent runs so each migration is applied once", { skip }, async () => {
  await withDisposableSchema(async ({ schema, query }) => {
    const results = await Promise.all([
      runMigrations({ databaseUrl: TEST_DATABASE_URL, schema }),
      runMigrations({ databaseUrl: TEST_DATABASE_URL, schema }),
    ]);

    const applied = results.flatMap((result) => result.applied);
    assert.equal(applied.length, 3);
    assert.deepEqual(
      applied.map((migration) => migration.version).sort(),
      ["0001", "0002", "0003"],
    );
    assert.equal((await migrationRows(query, schema)).length, 3);
  });
});

test("warns about an applied migration whose file was deleted", { skip }, async (t) => {
  const dir = await makeTempMigrations({
    "0001_temporary.sql": "CREATE TABLE temporary_table (id integer);",
  });
  t.after(() => removeTempDir(dir));

  await withDisposableSchema(async ({ schema }) => {
    await runMigrations({ databaseUrl: TEST_DATABASE_URL, dir, schema });

    await rm(path.join(dir, "0001_temporary.sql"));
    const second = await runMigrations({ databaseUrl: TEST_DATABASE_URL, dir, schema });

    assert.deepEqual(second.applied, []);
    assert.deepEqual(second.skipped, []);
    assert.deepEqual(second.missing, ["0001"]);
  });
});

test("reports an unreachable database", { skip }, async () => {
  await assert.rejects(
    runMigrations({
      databaseUrl: "postgres://postgres:postgres@127.0.0.1:1/neofax_unreachable",
      schema: "public",
    }),
  );

  const result = runCli([], {
    env: { DATABASE_URL: "postgres://postgres:postgres@127.0.0.1:1/neofax_unreachable" },
  });
  assert.equal(result.status, 1);
});

test("the integration wrapper refuses unsafe targets", () => {
  const wrapper = path.join(BN_DIR, "scripts", "test-integration.js");

  const sameUrl = runNodeScript(wrapper, [], {
    env: { TEST_DATABASE_URL: TEST_DATABASE_URL, DATABASE_URL: TEST_DATABASE_URL },
  });
  assert.equal(sameUrl.status, 1);
  assert.match(sameUrl.stderr, /must not equal DATABASE_URL/);

  const productionLooking = runNodeScript(wrapper, [], {
    env: {
      TEST_DATABASE_URL: "postgres://postgres:postgres@localhost:5432/neofax_prod",
      DATABASE_URL: undefined,
    },
  });
  assert.equal(productionLooking.status, 1);
  assert.match(productionLooking.stderr, /must contain "test"/);
});

test("the CLI applies migrations and then reports nothing pending", { skip }, async () => {
  await withDisposableSchema(async ({ schema }) => {
    const first = runCli([`--schema=${schema}`], { env: { DATABASE_URL: TEST_DATABASE_URL } });
    assert.equal(first.status, 0, first.stderr);
    assert.match(first.stdout, /Applied 0001_baseline/);

    const second = runCli([`--schema=${schema}`], { env: { DATABASE_URL: TEST_DATABASE_URL } });
    assert.equal(second.status, 0, second.stderr);
    assert.match(second.stdout, /No pending migrations\./);
  });
});
