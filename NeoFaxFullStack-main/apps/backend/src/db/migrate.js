import { createHash } from "node:crypto"
import { readdir, readFile } from "node:fs/promises"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { getDatabase } from "../config/pgPromise.js"

export const MIGRATIONS_DIR = fileURLToPath(new URL("../../db/migrations", import.meta.url))

const FILENAME_RE = /^(\d{4,})_([A-Za-z0-9._-]+)\.sql$/
const SCHEMA_RE = /^[A-Za-z_][A-Za-z0-9_$]*$/
const ADVISORY_LOCK_ID = 4242424242424242
const POLL_INTERVAL_MS = 500

export class MigrationError extends Error {
  constructor(message) {
    super(message)
    this.name = "MigrationError"
  }
}

function sha256Hex(buffer) {
  return createHash("sha256").update(buffer).digest("hex")
}

function quoteIdent(name) {
  return `"${String(name).replace(/"/g, '""')}"`
}

function defaultLogger() {
  const line = (level, msg, data) => {
    const suffix = data === undefined ? "" : ` - ${typeof data === "string" ? data : JSON.stringify(data)}`
    return `[${level}] ${msg}${suffix}`
  }
  return {
    info: (msg, data) => console.log(`[migrate] ${line("INFO", msg, data)}`),
    warn: (msg, data) => console.warn(`[migrate] ${line("WARN", msg, data)}`),
    error: (msg, data) => console.error(`[migrate] ${line("ERROR", msg, data)}`),
  }
}

export async function readMigrations(dir = MIGRATIONS_DIR) {
  const entries = await readdir(dir, { withFileTypes: true })
  const migrations = []
  const byVersion = new Map()

  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => entry.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))

  for (const fileName of files) {
    const match = fileName.match(FILENAME_RE)
    if (!match) {
      console.warn(`[migrate] Ignoring non-migration file in ${dir}: ${fileName}`)
      continue
    }
    const version = match[1]
    const name = match[2]
    const filePath = path.join(dir, fileName)
    const sqlBuffer = await readFile(filePath)
    const checksum = sha256Hex(sqlBuffer)
    const migration = {
      version,
      name,
      fileName,
      path: filePath,
      sql: sqlBuffer.toString("utf8"),
      checksum,
    }
    if (byVersion.has(version)) {
      throw new MigrationError(`Duplicate migration version ${version}: ${byVersion.get(version).fileName} and ${fileName}`)
    }
    byVersion.set(version, migration)
    migrations.push(migration)
  }

  migrations.sort((a, b) => {
    const versionDiff = Number(a.version) - Number(b.version)
    if (versionDiff !== 0) return versionDiff
    return a.fileName < b.fileName ? -1 : a.fileName > b.fileName ? 1 : 0
  })

  return migrations
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export async function runMigrations({
  dir = MIGRATIONS_DIR,
  databaseUrl = process.env.DATABASE_URL,
  schema = "public",
  lockTimeoutMs = 60000,
  logger,
} = {}) {
  if (!databaseUrl) {
    throw new MigrationError("DATABASE_URL is not set")
  }
  if (typeof schema !== "string" || !SCHEMA_RE.test(schema)) {
    throw new MigrationError(`Invalid schema name: ${schema}`)
  }

  const migrations = await readMigrations(dir)
  const log = logger || defaultLogger()
  const db = getDatabase(databaseUrl)
  const qSchema = quoteIdent(schema)
  const migrationsTable = `${qSchema}."schema_migrations"`

  let conn = null
  try {
    conn = await db.connect()

    try {
      await conn.query(`CREATE SCHEMA IF NOT EXISTS ${qSchema}`)
    } catch (error) {
      // Production normally pre-creates the target schema; only surface real failures.
      if (error.code !== "42501") {
        throw error
      }
    }
    await conn.query(`SET search_path TO ${qSchema}`)

    const lockStartedAt = Date.now()
    let acquired = false
    while (!acquired) {
      const result = await conn.query(`SELECT pg_try_advisory_lock($1::bigint)`, [ADVISORY_LOCK_ID])
      const rows = Array.isArray(result) ? result : result.rows
      acquired = Boolean(rows[0] && rows[0].pg_try_advisory_lock)
      if (acquired) break
      if (Date.now() - lockStartedAt >= lockTimeoutMs) {
        throw new MigrationError("Timed out waiting for the migration lock")
      }
      await sleep(POLL_INTERVAL_MS)
    }

    await conn.query(`
      CREATE TABLE IF NOT EXISTS ${migrationsTable} (
        version text PRIMARY KEY,
        name text NOT NULL,
        checksum text NOT NULL,
        applied_at timestamptz NOT NULL DEFAULT now(),
        execution_ms integer NOT NULL
      )
    `)

    // Validation phase: every applied checksum must match before applying anything.
    const appliedResult = await conn.query(`SELECT version, name, checksum FROM ${migrationsTable}`)
    const appliedRows = Array.isArray(appliedResult) ? appliedResult : appliedResult.rows
    const appliedByVersion = new Map()
    const skipped = []
    const missing = []
    for (const row of appliedRows) {
      const migration = migrations.find((m) => m.version === row.version)
      if (!migration) {
        missing.push(row.version)
        log.warn(`Migration ${row.version} (${row.name}) has no migration file; skipping.`)
        continue
      }
      appliedByVersion.set(migration.version, migration)
      if (row.checksum !== migration.checksum) {
        throw new MigrationError(
          `Migration checksum mismatch for ${migration.fileName}: applied ${row.checksum}, expected ${migration.checksum}`
        )
      }
      skipped.push(migration.version)
    }
    skipped.sort((a, b) => Number(a) - Number(b))

    const pending = migrations.filter((m) => !appliedByVersion.has(m.version))

    const applied = []
    for (const migration of pending) {
      const startedAt = Date.now()
      try {
        await conn.query("BEGIN")
        await conn.query(migration.sql)
        await conn.query(
          `INSERT INTO ${migrationsTable} (version, name, checksum, applied_at, execution_ms) VALUES ($1, $2, $3, now(), $4)`,
          [migration.version, migration.name, migration.checksum, Date.now() - startedAt]
        )
        await conn.query("COMMIT")
        const executionMs = Date.now() - startedAt
        applied.push({ version: migration.version, name: migration.name, executionMs })
        log.info(`Applied ${migration.fileName}`, `${executionMs} ms`)
      } catch (error) {
        try {
          await conn.query("ROLLBACK")
        } catch (rollbackError) {
          // Ignore rollback failures; the original migration error matters more.
        }
        throw new MigrationError(`Migration ${migration.fileName} failed: ${error.message}`)
      }
    }

    return { applied, skipped, missing, schema }
  } finally {
    if (conn) {
      let unlockError = null
      try {
        await conn.query(`SELECT pg_advisory_unlock($1::bigint)`, [ADVISORY_LOCK_ID])
      } catch (error) {
        unlockError = error
      }
      if (unlockError) {
        // Release the connection forcefully instead of returning it to the pool with the lock held.
        try {
          await conn.done(true)
        } catch (killError) {
          // The connection may already be gone; nothing further to do.
        }
      } else {
        await conn.done()
      }
    }
    // Do not end the pool: getDatabase() shares it with other callers.
  }
}
