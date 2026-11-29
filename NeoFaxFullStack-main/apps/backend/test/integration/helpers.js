import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDatabase } from "../../src/config/pgPromise.js";

export const BN_DIR = fileURLToPath(new URL("../../", import.meta.url));
export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

function normalizeUrl(url) {
  return String(url).trim().replace(/\/+$/, "");
}

function databaseNameFromUrl(url) {
  try {
    const segments = new URL(url).pathname.split("/").filter(Boolean);
    return segments.length > 0 ? segments[segments.length - 1] : "";
  } catch {
    const parts = String(url).split("/");
    return parts[parts.length - 1] || "";
  }
}

/**
 * Refuses to run against a database that is not clearly disposable.
 * The integration suite is never allowed to touch the app's DATABASE_URL.
 */
export function assertSafeTestDatabase() {
  assert.ok(TEST_DATABASE_URL, "TEST_DATABASE_URL is not set");
  const databaseUrl = process.env.DATABASE_URL;
  if (databaseUrl) {
    assert.notEqual(
      normalizeUrl(TEST_DATABASE_URL),
      normalizeUrl(databaseUrl),
      "TEST_DATABASE_URL must not equal DATABASE_URL",
    );
  }
  assert.match(
    databaseNameFromUrl(TEST_DATABASE_URL),
    /test/i,
    "TEST_DATABASE_URL database name must contain 'test'",
  );
}

function quoteIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`;
}

/**
 * Creates a throwaway schema inside TEST_DATABASE_URL and drops it on cleanup.
 * Tests pass the schema name to runMigrations, so nothing lands in public.
 */
export async function createDisposableSchema() {
  assertSafeTestDatabase();

  const db = getDatabase(TEST_DATABASE_URL);
  const schema = `it_${randomBytes(6).toString("hex")}`;
  await db.none(`CREATE SCHEMA ${quoteIdent(schema)}`);

  return {
    schema,
    query: (sql, params) => db.query(sql, params),
    async drop() {
      await db.none(`DROP SCHEMA IF EXISTS ${quoteIdent(schema)} CASCADE`);
      // The pool is shared across tests; only the disposable schema is
      // dropped here. Closing it would break later tests using the same URL.
    },
  };
}

export async function withDisposableSchema(run) {
  const context = await createDisposableSchema();
  try {
    return await run(context);
  } finally {
    await context.drop();
  }
}

export async function makeTempMigrations(files) {
  const dir = await mkdtemp(path.join(tmpdir(), "neofax-migrations-"));
  for (const [name, sql] of Object.entries(files)) {
    await writeFile(path.join(dir, name), sql);
  }
  return dir;
}

export async function removeTempDir(dir) {
  await rm(dir, { recursive: true, force: true });
}

/**
 * Runs a node script with a controlled environment. Passing `undefined` for a
 * key removes it, which is how the CLI tests simulate a missing DATABASE_URL.
 */
export function runNodeScript(scriptPath, args = [], { cwd = BN_DIR, env = {} } = {}) {
  const childEnv = { ...process.env };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) {
      delete childEnv[key];
    } else {
      childEnv[key] = value;
    }
  }

  const result = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
    env: childEnv,
    encoding: "utf8",
  });

  return {
    status: result.status,
    signal: result.signal,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

export function runCli(args = [], options = {}) {
  return runNodeScript(path.join(BN_DIR, "scripts", "migrate.js"), args, options);
}
