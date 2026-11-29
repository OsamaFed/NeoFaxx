import "../src/config/env.js"
import { runMigrations } from "../src/db/migrate.js"

const USAGE = `Usage: node scripts/migrate.js [options]

Options:
  --dir=<path>    Directory containing migration files (default: apps/backend/db/migrations)
  --schema=<name> Target database schema (default: public)
  --help          Show this help message
`

function printUsage(stream) {
  stream.write(`${USAGE}\n`)
}

function parseArgs(argv) {
  const options = { dir: undefined, schema: undefined }
  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") {
      return { help: true }
    }
    if (arg.startsWith("--dir=")) {
      options.dir = arg.slice("--dir=".length)
      continue
    }
    if (arg.startsWith("--schema=")) {
      options.schema = arg.slice("--schema=".length)
      continue
    }
    return { error: arg }
  }
  return { options }
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) {
    printUsage(process.stdout)
    process.exit(0)
  }
  if (args.error) {
    process.stderr.write(`Unknown option: ${args.error}\n\n`)
    printUsage(process.stderr)
    process.exit(2)
  }

  const dir = args.options.dir || undefined
  const schema = args.options.schema || "public"

  if (!process.env.DATABASE_URL) {
    process.stderr.write("DATABASE_URL is not set\n")
    process.exit(1)
  }

  try {
    const result = await runMigrations({ dir, schema, databaseUrl: process.env.DATABASE_URL })
    if (result.applied.length > 0) {
      for (const migration of result.applied) {
        console.log(`Applied ${migration.version}_${migration.name} (${migration.executionMs} ms)`)
      }
    } else {
      console.log("No pending migrations.")
    }
    console.log(
      `Schema ${result.schema}: ${result.applied.length} migration(s) applied, ${result.skipped.length} skipped.`
    )
    process.exit(0)
  } catch (error) {
    process.stderr.write(`${error.message}\n`)
    process.exit(1)
  }
}

main()
