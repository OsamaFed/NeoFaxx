import "./env.js"
import { pgp, getDatabase } from "./pgPromise.js"
import { logger } from "../utils/logger.js"

pgp.pg.types.setTypeParser(pgp.pg.types.builtins.DATE, (value) => value)

export const db = getDatabase(process.env.DATABASE_URL)

export const initDatabase = async () => {
  try {
    await db.one("SELECT 1")
    logger.info("Database connected successfully")
  } catch (error) {
    // Keep the listener alive through transient database outages; affected routes return 503.
    logger.error("Database connection failed", { message: error.message })
    throw error
  }
}
