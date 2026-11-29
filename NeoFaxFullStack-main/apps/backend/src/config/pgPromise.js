import pgPromise from "pg-promise"
import { logger } from "../utils/logger.js"

// Share one pg-promise instance: duplicate instances warn and pgp.end() can end unrelated pools.
export const pgp = pgPromise({
  error: (error, context) => {
    logger.error("Database error", {
      message: error.message,
      context: context?.query
    })
  }
})

// Reuse one pool per connection. Call releaseConnection(), not db.$pool.end().
const databases = new Map()

export function getDatabase(connection) {
  const key = typeof connection === "string" ? connection : JSON.stringify(connection)
  let db = databases.get(key)
  if (!db) {
    db = pgp(connection)
    databases.set(key, db)
  }
  return db
}

// For tests that need to drop a temporary schema without shutting down a pool
// that other callers still share.
export async function releaseConnection(connection) {
  const key = typeof connection === "string" ? connection : JSON.stringify(connection)
  const db = databases.get(key)
  if (db) {
    databases.delete(key)
    await db.$pool.end()
  }
}
