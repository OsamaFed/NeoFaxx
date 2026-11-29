import { spawnSync } from "node:child_process"

function normalizeUrl(url) {
  return String(url).trim().replace(/\/+$/, "")
}

function databaseNameFromUrl(url) {
  try {
    const parsed = new URL(url)
    const segments = parsed.pathname.split("/").filter(Boolean)
    return segments.length > 0 ? segments[segments.length - 1] : ""
  } catch {
    const parts = String(url).split("/")
    const last = parts[parts.length - 1]
    return last || ""
  }
}

function fail(message) {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

if (!process.env.TEST_DATABASE_URL) {
  console.log("TEST_DATABASE_URL is not set — skipping integration tests.")
  process.exit(0)
}

const testDatabaseUrl = normalizeUrl(process.env.TEST_DATABASE_URL)
const databaseUrl = process.env.DATABASE_URL ? normalizeUrl(process.env.DATABASE_URL) : ""

if (databaseUrl && testDatabaseUrl === databaseUrl) {
  fail(
    `TEST_DATABASE_URL must not equal DATABASE_URL (both resolved to ${testDatabaseUrl}). ` +
      `Integration tests must run against a disposable database.`
  )
}

const databaseName = databaseNameFromUrl(testDatabaseUrl)
if (!/test/i.test(databaseName)) {
  fail(
    `TEST_DATABASE_URL database name "${databaseName}" must contain "test" (case-insensitive) to prevent ` +
      `pointing the integration suite at a real database.`
  )
}

const result = spawnSync(process.execPath, ["--test", "test/integration/*.test.js"], {
  stdio: "inherit",
})

process.exit(result.status === null ? 1 : result.status)
