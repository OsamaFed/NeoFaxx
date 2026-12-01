import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";

import { MigrationError, readMigrations, runMigrations } from "../src/db/migrate.js";
import { makeTempMigrations, removeTempDir, runCli } from "./integration/helpers.js";

test("reads migrations in numeric order", async (t) => {
  const dir = await makeTempMigrations({
    "0010_c.sql": "SELECT 10;",
    "0001_a.sql": "SELECT 1;",
    "0002_b.sql": "SELECT 2;",
  });
  t.after(() => removeTempDir(dir));

  const migrations = await readMigrations(dir);
  assert.deepEqual(
    migrations.map((migration) => migration.version),
    ["0001", "0002", "0010"],
  );
  assert.equal(migrations[0].name, "a");
  assert.equal(migrations[0].fileName, "0001_a.sql");
  assert.equal(migrations[2].fileName, "0010_c.sql");
});

test("ignores files that are not numbered migrations", async (t) => {
  const dir = await makeTempMigrations({
    "0001_real.sql": "SELECT 1;",
    "README.md": "notes",
    "1_short.sql": "SELECT 1;",
    "0002_missing-extension.sql.bak": "SELECT 2;",
  });
  t.after(() => removeTempDir(dir));

  const migrations = await readMigrations(dir);
  assert.deepEqual(
    migrations.map((migration) => migration.fileName),
    ["0001_real.sql"],
  );
});

test("an empty directory yields no migrations", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "neofax-migrations-empty-"));
  t.after(() => removeTempDir(dir));

  assert.deepEqual(await readMigrations(dir), []);
});

test("rejects two files that declare the same version", async (t) => {
  const dir = await makeTempMigrations({
    "0001_a.sql": "SELECT 1;",
    "0001_b.sql": "SELECT 2;",
  });
  t.after(() => removeTempDir(dir));

  await assert.rejects(readMigrations(dir), (error) => {
    assert.ok(error instanceof MigrationError);
    assert.match(error.message, /Duplicate migration version 0001/);
    return true;
  });
});

test("checksum is sha256 of the raw file and changes with the content", async (t) => {
  const dir = await makeTempMigrations({ "0001_a.sql": "SELECT 1;\n" });
  t.after(() => removeTempDir(dir));

  const [first] = await readMigrations(dir);
  assert.match(first.checksum, /^[0-9a-f]{64}$/);
  assert.equal(first.checksum, createHash("sha256").update("SELECT 1;\n").digest("hex"));

  await writeFile(path.join(dir, "0001_a.sql"), "SELECT 2;\n");
  const [second] = await readMigrations(dir);
  assert.notEqual(second.checksum, first.checksum);
});

test("refuses to run without DATABASE_URL before touching the database", async () => {
  // Use null to explicitly override CI's DATABASE_URL rather than triggering
  // runMigrations' default value from process.env.
  await assert.rejects(runMigrations({ databaseUrl: null }), (error) => {
    assert.ok(error instanceof MigrationError);
    assert.match(error.message, /DATABASE_URL is not set/);
    return true;
  });
});

test("the CLI exits 1 and explains a missing DATABASE_URL", async (t) => {
  // Run from a directory without a .env so dotenv cannot supply the URL.
  const cwd = await mkdtemp(path.join(tmpdir(), "neofax-cli-nodb-"));
  t.after(() => removeTempDir(cwd));

  const result = runCli([], { cwd, env: { DATABASE_URL: undefined } });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /DATABASE_URL is not set/);
});

test("the CLI prints usage for --help and exits 0", () => {
  const result = runCli(["--help"]);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /Usage: node scripts\/migrate\.js/);
});

test("the CLI rejects an unknown flag with exit code 2", () => {
  const result = runCli(["--bogus"]);
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Unknown option: --bogus/);
});
