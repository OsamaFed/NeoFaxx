import { logger } from "../utils/logger.js"

export const errorHandler = (err, req, res, next) => {
  const status = err.status || 500
  const isOperational = err.isOperational === true || typeof err.status === "number"
  const message = isOperational ? err.message || "Internal Server Error" : "Internal Server Error"

  const level = status >= 500 ? "error" : "warn"
  logger[level](`${req.method} ${req.originalUrl} failed`, {
    message,
    status,
    stack: process.env.NODE_ENV === "development" ? err.stack : undefined
  })

  res.status(status).json({
    status: "error",
    message,
    ...(err.code && { code: err.code }),
    ...(err.details && { details: err.details }),
    ...(process.env.NODE_ENV === "development" && { stack: err.stack })
  })
}
